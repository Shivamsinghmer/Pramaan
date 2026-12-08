import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import TesseractCore from 'tesseract.js-core/tesseract-core-lstm.wasm.js';
import { containsPrivateDetails } from './telegram-flow.mjs';

export const photoLimit = 2 * 1024 * 1024;
const reject = (message,status=422) => { throw Object.assign(new Error(message),{status}); };
const unavailable = 'Photo scan unavailable. Try again or submit without a photo.';
let scanning = false;

async function readText(photo) {
  let api, core;
  let stage='engine';
  try {
    // A fresh in-memory filesystem per scan. No external requests, worker paths or disk cache.
    core=await TesseractCore({print:()=>{},printErr:()=>{}});
    stage='languages';
    for (const code of ['eng','hin']) {
      const filename=code+'.traineddata';
      const path=join(/* turbopackIgnore: true */ process.cwd(),'node_modules','@tesseract.js-data',code,'4.0.0_best_int',filename+'.gz');
      core.FS.writeFile('/'+filename,gunzipSync(await readFile(path)));
    }
    stage='init';
    api=new core.TessBaseAPI();
    if (api.Init(null,'eng+hin',1,null)!==0) throw new Error();
    api.SetVariable('tessedit_pageseg_mode','11');
    stage='recognition';
    core.FS.writeFile('/input',photo);
    if (api.SetImageFile(1,0)===1 || api.Recognize(null)===-1) throw new Error();
    return api.GetUTF8Text();
  } catch {
    console.warn('Photo scanner unavailable at '+stage);
    reject(unavailable,503);
  } finally {
    if (api) { api.End(); core.destroy(api); }
  }
}

export function privatePhotoText(text) {
  const normalized = text.normalize('NFKC').replace(/[०-९]/g,d=>String(d.charCodeAt(0)-0x966))
    .replace(/(?<=\d)[\s().-]+(?=\d)/g,'');
  // OCR may drop a digit or confuse zeros and ones with letters.
  const numbers=normalized.replace(/[oO]/g,'0').replace(/[Il|]/g,'1');
  return containsPrivateDetails(normalized) || /\d{8,}/.test(numbers) ||
    /(?:aadha+a?r|आधार|password|पासवर्ड|ओटीपी|\botp\b|\bpin\b\W*\d{4,}|\bpan card\b|permanent account number)|\b[a-z]{5}\d{4}[a-z]\b/iu.test(normalized);
}

export async function scanPhoto(bytes) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length>photoLimit) reject('Choose one photo up to 2 MB.',413);
  if (scanning) reject('The scanner is busy. Try again shortly or submit without a photo.',429);
  scanning=true;
  try {
    const image=sharp(bytes,{limitInputPixels:25_000_000,failOn:'warning'});
    const {format,width,height,pages}=await image.metadata();
    if (!['jpeg','png','webp'].includes(format) || pages>1) reject('Choose a single JPEG, PNG or WebP photo.');
    if (Math.min(width,height)<160) reject('This photo is too small. Choose a clearer photo at least 160 pixels on each side.');
    // Rebuild the pixels. Sharp strips GPS, EXIF, embedded thumbnails and trailing payloads.
    const clean=await image.rotate().flatten({background:'#fff'}).resize({
      width:1440,height:1440,fit:'inside',withoutEnlargement:true,
    }).jpeg({quality:82}).toBuffer();
    const sample=await sharp(clean).resize({width:1024,height:1024,fit:'inside',withoutEnlargement:true}).greyscale().png().toBuffer();
    const {channels:[light]}=await sharp(sample).stats();
    if (light.stdev<5 || light.mean<9 || light.mean>249)
      reject('Very little detail is visible. Choose a clearer, well-lit photo or continue without one.');
    const text=await readText(sample);
    if (privatePhotoText(text)) reject('Possible private details detected. Cover personal text or choose another photo.');
    return clean;
  } catch (error) {
    if (error.status) throw error;
    reject('Cannot read this photo. Choose a valid JPEG, PNG or WebP up to 25 megapixels.');
  } finally {
    scanning=false;
  }
}
