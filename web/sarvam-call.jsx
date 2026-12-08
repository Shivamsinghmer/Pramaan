'use client';

import { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff } from 'lucide-react';
import { manageCallAudio } from './sarvam-audio.mjs';

const statusLabels = {
  connecting: 'Connecting to Sarvam…',
  connected: 'Connected',
  listening: 'Listening…',
  speaking: 'Pramaan is speaking…',
  finishing: 'Playing the end of the call…',
};
const callEndedNotice = 'Call ended. Keep your tracking number and PIN if Pramaan gave you both. You can also register or track a complaint in web chat.';
const interruptedNotice = 'The call connection closed. Start a new call or continue in web chat.';
const greeting = 'नमस्ते, मैं प्रमाण हूँ, कानपुर नगर का शिकायत सहायक। क्या आप नई शिकायत दर्ज करना चाहते हैं या पहले से दर्ज शिकायत की स्थिति जानना चाहते हैं?';

export default function SarvamCall({ config, onActiveChange }) {
  const session = useRef(null);
  const transcript = useRef(null);
  const [status, setStatus] = useState('idle');
  const [notice, setNotice] = useState('');
  const [lines, setLines] = useState([]);

  useEffect(() => () => {
    const active = session.current;
    session.current = null;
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
    const call = {};
    session.current = call;
    setLines([]);
    setNotice('');
    setStatus('connecting');
    onActiveChange(true);

    try {
      const { ConversationAgent, BrowserAudioInterface, InteractionType } = await import('sarvam-conv-ai-sdk/browser');
      if (session.current !== call) return;
      const audio = manageCallAudio(new BrowserAudioInterface());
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
          initial_bot_message: greeting,
          user_identifier_type: 'custom',
          user_identifier: crypto.randomUUID(),
          input_sample_rate: 16000,
          output_sample_rate: 16000,
        },
        audioInterface: audio,
        stateCallback: state => {
          if (session.current !== call || call.finishing) return;
          if (state === 'error') finish(interruptedNotice);
          else if (state in statusLabels) setStatus(state);
        },
        transcriptCallback: ({ role, content }) => {
          if (session.current === call && content) setLines(items => [...items, { role, content }]);
        },
        endCallback: () => finish(callEndedNotice),
      });
      async function finish(message) {
        if (session.current !== call || call.finishing) return;
        call.finishing = true;
        setStatus('finishing');
        await audio.finishPlayback();
        if (session.current === call) end(message);
      }
      call.agent = agent;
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
    session.current = null;
    setStatus('idle');
    setNotice(message);
    onActiveChange(false);
    void active?.agent?.stop().catch(() => {});
  }

  return <div>
    <p>Speak after Pramaan finishes. Look for <strong>Listening…</strong> before you answer.</p>
    {lines.length > 0 && <div className="transcript" ref={transcript} role="log" aria-label="Call transcript">
      {lines.map(({ role, content }, index) => <div key={index} className={`turn ${role === 'user' ? 'turn--user' : 'turn--assistant'}`}>
        <div className="bubble"><strong>{role === 'user' ? 'You' : 'Pramaan'}</strong><div>{content}</div></div>
      </div>)}
    </div>}
    <p role="status">{statusLabels[status] || notice}</p>
    {status === 'idle'
      ? <button className="primary" onClick={start}><Phone size={16} /> Start Sarvam call</button>
      : <button className="primary" onClick={() => end(callEndedNotice)}><PhoneOff size={16} /> End call</button>}
  </div>;
}
