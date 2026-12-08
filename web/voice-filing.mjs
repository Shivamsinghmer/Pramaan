// Treat receipt claims as untrusted until this exact call has a committed filing.
export function claimsReceipt(text) {
  const normalized = text.normalize('NFKC').toLowerCase();
  return /(?:[0-9०-९][\s,।.·-]*){6}|(?:(?:शून्य|जीरो|ज़ीरो|एक|दो|तीन|चार|पाँच|पांच|छह|छः|सात|आठ|नौ|zero|one|two|three|four|five|six|seven|eight|nine)[\s,।.·-]+){4}/u.test(normalized)
    || /(?:दर्ज|रजिस्टर|पंजीकृत)\s+(?:हो (?:गई|गयी|गया|चुकी)|कर (?:दी|दिया|ली|लिया))|(?:your |the )?(?:complaint|report|grievance) (?:has been |was |is )(?:successfully )?(?:filed|registered|submitted)|(?:i['’]ve|i have) (?:filed|registered|submitted)/i.test(normalized)
    || /(?:आपका|आपकी|आपके|your)\s+(?:ट्रैकिंग|शिकायत|tracking|complaint)\s*(?:नंबर|नम्बर|पिन|number|reference|pin)\s*(?:है|ये है|is|[:—])/i.test(normalized);
}

export async function checkFiling(interactionId) {
  if (!interactionId) return false;
  const response = await fetch('/api/sarvam/filing-check', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({interactionId}),
    signal:AbortSignal.timeout(6500), cache:'no-store', redirect:'error',
  });
  if (!response.ok) throw new Error('Call verification unavailable');
  return (await response.json()).saved === true;
}

export function receiptGuard(verify, blocked) {
  let pending, failed = false, saved = false;
  let waiting, release, timer;
  function settle() {
    clearTimeout(timer);
    release?.();
    waiting = release = undefined;
  }
  function stop() {
    if (failed) return;
    failed = true;
    settle();
    blocked();
  }
  return {
    get saved() { return saved; },
    // Audio may lead the transcript. Pause the SDK queue at the end of a
    // caller's turn so even the first chunk waits for classification.
    callerTurn() {
      if (saved || failed) return;
      waiting ??= new Promise(resolve => { release = resolve; });
      clearTimeout(timer);
      timer = setTimeout(stop, 20_000);
    },
    dispose() { failed = true; settle(); },
    async allow(text) {
      settle();
      if (failed) return false;
      if (saved || !claimsReceipt(text)) return true;
      pending ??= verify().then(result => {
        saved = result === true;
        return saved;
      }).catch(() => false).then(ok => {
        if (!ok) stop();
        return ok;
      });
      return pending;
    },
    async playable() {
      if (waiting) await waiting;
      return !failed && (!pending || await pending);
    },
  };
}
