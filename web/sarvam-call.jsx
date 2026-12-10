'use client';

import { useEffect, useRef, useState } from 'react';
import {translator} from './resident-copy.mjs';
import { VoicePanel } from './voice-assistant';
import { manageCallAudio } from './sarvam-audio.mjs';
import { appendCallLine } from './call-transcript.mjs';
import { voiceGreeting } from '../shared/chat-languages.mjs';
import { checkFiling, receiptGuard } from './voice-filing.mjs';

const statusLabels = {
  connecting: 'Connecting to Sarvam…',
  connected: 'Connected',
  listening: 'Listening…',
  speaking: 'Pramaan is speaking…',
  finishing: 'Playing the end of the call…',
};
const callEndedNotice = 'Call ended.';
const unverified = 'शिकायत दर्ज होने की पुष्टि नहीं हुई। इस कॉल के नंबर पर भरोसा न करें। Web chat में स्थिति जाँचें। Filing unverified. Check the status in web chat before trying again.';
const verified = 'शिकायत दर्ज हो गई है। अपना नंबर और पिन सुरक्षित रखें। कॉल वापस पाने के लिए वेब चैट में स्थिति जाँचकर मोबाइल नंबर जोड़ें। Complaint saved. Keep your tracking number and PIN private. To request a callback, verify them in web chat and add your mobile number.';
const interruptedNotice = 'The call connection closed. Start a new call or continue in web chat.';
export default function SarvamCall({ config, onActiveChange, language }) {
  const tr=translator(language);
  const labels=tr(statusLabels,
    {connecting:'कनेक्ट हो रहा है…',connected:'कॉल जुड़ गई',listening:'सुन रहे हैं…',speaking:'प्रमाण बोल रहा है…',finishing:'कॉल पूरी हो रही है…'},
    {connecting:'رابطہ ہو رہا ہے…',connected:'کال مل گئی',listening:'سن رہے ہیں…',speaking:'پرمان بول رہا ہے…',finishing:'کال ختم ہو رہی ہے…'});
  const session = useRef(null);
  const lastCall = useRef(null);
  const transcript = useRef(null);
  const [status, setStatus] = useState('idle');
  const [notice, setNotice] = useState('');
  const [lines, setLines] = useState([]);
  const [filing, setFiling] = useState('');

  useEffect(() => () => {
    const active = session.current;
    session.current = null;
    active?.guard?.dispose();
    void active?.agent?.stop().catch(() => {});
  }, []);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [lines]);

  async function start() {
    if (session.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice('Voice calls need a microphone and a secure browser connection.');
      return;
    }
    const call = { callerSpoke: false };
    lastCall.current = null;
    session.current = call;
    setLines([]);
    setFiling('');
    setNotice('');
    setStatus('connecting');
    onActiveChange(true);

    try {
      const { ConversationAgent, BrowserAudioInterface, InteractionType } = await import('sarvam-conv-ai-sdk/browser');
      if (session.current !== call) return;
      const opening = config.initial_bot_message || voiceGreeting;
      const audio = manageCallAudio(new BrowserAudioInterface(), () => {
        if (session.current === call && !call.callerSpoke) {
          setLines(items => appendCallLine(items, { role: 'bot', content: opening, source: 'audio' }));
        }
      });
      const guard = receiptGuard(async () => {
        setFiling('शिकायत जाँच रहे हैं… Checking the saved complaint…');
        const saved = await checkFiling(call.agent.getInteractionId());
        if (saved && session.current === call) setFiling(verified);
        return saved;
      }, () => {
        if (session.current !== call) return;
        audio.interrupt();
        setFiling(unverified);
        end(callEndedNotice);
      });
      const play = audio.output.bind(audio);
      audio.output = async (pcm, rate) => {
        if (await guard.playable() && session.current === call) await play(pcm, rate);
      };
      const startAudio = audio.start.bind(audio);
      audio.start = async callback => {
        try {
          if (session.current !== call) return;
          await startAudio(callback);
        } catch (error) {
          if (session.current === call) end(error.name === 'NotAllowedError'
            ? 'Allow microphone access in your browser to start a call.'
            : 'The microphone couldn’t start. Check your audio input and try again.');
        } finally {
          // A microphone request can finish after the call has already closed.
          if (session.current !== call) await audio.stop().catch(() => {});
        }
      };
      const agent = new ConversationAgent({
        apiKey: '',
        baseUrl: '/api/sarvam/',
        config: {
          ...config,
          interaction_type: InteractionType.CALL,
          initial_bot_message: opening,
          user_identifier_type: 'custom',
          user_identifier: crypto.randomUUID(),
          input_sample_rate: 16000,
          output_sample_rate: 16000,
        },
        audioInterface: audio,
        audioCallback: message => {
          if (message.status === 'completed' && session.current === call && !call.finishing) setStatus('listening');
        },
        stateCallback: state => {
          if (session.current !== call || call.finishing) return;
          if (state === 'error') finish(interruptedNotice);
          else if (state in statusLabels) setStatus(state);
        },
        textCallback: ({ text }) => {
          if (!call.callerSpoke) return showLine('bot', text, 'text');
        },
        transcriptCallback: ({ role, content }) => showLine(role, content, 'transcript'),
        endCallback: () => finish(callEndedNotice),
      });
      async function showLine(role, content, source) {
        if (session.current !== call || !content?.trim()) return;
        if (role === 'user') {
          call.callerSpoke = true;
          guard.callerTurn();
        } else if (!(await guard.allow(content))) return;
        if (session.current === call) setLines(items => appendCallLine(items, { role, content, source }));
      }
      async function finish(message) {
        if (session.current !== call || call.finishing) return;
        call.finishing = true;
        setStatus('finishing');
        if (!(await guard.playable())) return;
        await audio.finishPlayback();
        if (session.current === call) end(message);
      }
      call.agent = agent;
      call.guard = guard;
      await agent.start();
      if (session.current !== call) return await agent.stop();
      const connected = await agent.waitForConnect(12);
      if (!connected && !call.finishing && session.current === call) {
        end('Sarvam couldn’t connect. Start a new call to try again.');
      } else if (connected) {
        await agent.waitForDisconnect();
        await finish(interruptedNotice);
      }
    } catch {
      if (session.current === call) end('Couldn’t start the Sarvam call. Try again or use web chat.');
    }
  }

  function end(message) {
    const active = session.current;
    if (!active) return;
    const interactionId = active.agent?.getInteractionId();
    active.guard?.dispose();
    session.current = null;
    setStatus('idle');
    setNotice(message);
    onActiveChange(false);
    void active?.agent?.stop().catch(() => {});
    if (interactionId && !active.guard.saved) {
      const finished = active;
      lastCall.current = finished;
      void checkFiling(interactionId).then(saved => {
        if (lastCall.current !== finished) return;
        setFiling(previous => saved ? verified : previous === unverified ? previous :
          'इस कॉल से कोई नई शिकायत दर्ज नहीं हुई। No new complaint was saved during this call.');
      }).catch(() => {
        if (lastCall.current === finished) setFiling(unverified);
      });
    }
  }

  const inCall = status !== 'idle';
  const startLabel = tr('Start browser call','ब्राउज़र से कॉल करें','براؤزر سے کال کریں');
  const endLabel = tr('End call','कॉल बंद करें','کال ختم کریں');
  return <VoicePanel tr={tr} badge={inCall ? tr('In call','कॉल जारी','کال جاری') : tr('Browser','ब्राउज़र','براؤزر')}
    live={status === 'speaking' || status === 'listening'} processing={status === 'connecting' || status === 'finishing'}
    ending={inCall} caption={labels[status] || startLabel}
    actionLabel={inCall ? endLabel : startLabel} onAction={inCall ? () => end(callEndedNotice) : start}>
    {lines.length > 0 && <div className="transcript" ref={transcript} role="log" aria-label={tr('Call transcript','कॉल की बातचीत','کال کی گفتگو')}>
      {lines.map(({ role, content }, index) => <div key={index} className={`turn ${role === 'user' ? 'turn--user' : 'turn--assistant'}`}>
        <div className="bubble"><strong>{role === 'user' ? tr('You','आप','آپ') : 'Pramaan'}</strong><div>{content}</div></div>
      </div>)}
    </div>}
    {notice && <p role="status">{notice}</p>}
    {filing && <p role="status"><strong>{filing}</strong></p>}
  </VoicePanel>;
}
