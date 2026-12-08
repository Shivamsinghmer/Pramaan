'use client';

import { useState } from 'react';
import { ArrowRight } from './icons';

const places = [
  { city:'Varanasi', hindi:'वाराणसी', title:'The ghats of the Ganga',
    alt:'Wooden boats on the Ganga beneath the sun, with stone steps rising to the temples of Varanasi.' },
  { city:'Agra', hindi:'आगरा', title:'The Taj Mahal',
    alt:'The Taj Mahal beneath a rose-coloured sky, mirrored in a long garden pool.' },
  { city:'Lucknow', hindi:'लखनऊ', title:'The arches of Awadh',
    alt:'An illustrated Lucknow gateway with three scalloped arches and golden towers against a deep blue sky.' },
  { city:'Ayodhya', hindi:'अयोध्या', title:'Ram Mandir',
    alt:'A saffron flag above the carved sandstone towers of Ram Mandir, framed by green gardens.' },
];

export default function Heritage() {
  const [current, setCurrent] = useState(0);
  const selected = places[current];

  return <section className="heritage" id="heritage" aria-labelledby="heritage-title">
    <div className="content">
      <p className="heritage-kicker" lang="hi">उत्तर प्रदेश की विरासत</p>
      <h2 id="heritage-title">Postcards from Uttar Pradesh</h2>
      <div className="heritage-gallery">
        <figure id="heritage-print">
          <div className="heritage-art">
            {places.map(({city,alt},index) => {
              const base = '/heritage/' + city.toLowerCase();
              return <img key={city} alt={alt} aria-hidden={index !== current}
                src={base+'-800.webp'} srcSet={base+'-800.webp 800w, '+base+'-1672.webp 1672w'}
                sizes="(max-width: 840px) 94vw, (max-width: 1360px) 60vw, 800px"
                width="1672" height="941" loading="lazy" decoding="async"/>;
            })}
          </div>
          <figcaption aria-live="polite" aria-atomic="true">
            <span key={selected.city}>{selected.title} · {selected.city}</span>
            <small aria-hidden="true">0{current+1} / 04</small>
          </figcaption>
        </figure>
        <div className="heritage-index" role="group" aria-label="Choose a city">
          {places.map(({city,hindi},index) => (
            <button type="button" key={city} aria-controls="heritage-print" aria-pressed={index===current}
              onClick={()=>setCurrent(index)}>
              <img src={'/heritage/'+city.toLowerCase()+'-240.webp'} width="240" height="135" loading="lazy" alt=""/>
              <span>{city}<small lang="hi">{hindi}</small></span>
              <ArrowRight size={18}/>
            </button>
          ))}
        </div>
      </div>
    </div>
  </section>;
}
