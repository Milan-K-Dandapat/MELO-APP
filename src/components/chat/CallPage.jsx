import React, { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useParams, useNavigate } from 'react-router-dom';

const CallPage = () => {
  const { callId } = useParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState('Connecting...');
  const pcRef = useRef(null);
  const localAudioRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const createPeerConnection = () => {
    const pc = new RTCPeerConnection();
    pc.ontrack = (event) => {
      remoteAudioRef.current.srcObject = event.streams[0];
    };
    return pc;
  };

  useEffect(() => {
    const setupCall = async () => {
      const callDoc = doc(db, 'calls', callId);
      const unsub = onSnapshot(callDoc, async (snapshot) => {
        const data = snapshot.data();

        if (!data) {
          setStatus('Call not found or ended');
          return;
        }

        if (data.type === 'offer' && data.answer) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
          setStatus('In Call');
        } else if (data.type === 'offer' && data.offer) {
          pcRef.current = createPeerConnection();

          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach((track) => pcRef.current.addTrack(track, stream));
          localAudioRef.current.srcObject = stream;

          await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.offer));
          const answer = await pcRef.current.createAnswer();
          await pcRef.current.setLocalDescription(answer);

          await updateDoc(callDoc, { answer });
          setStatus('In Call');
        }
      });

      return () => unsub();
    };

    const start = async () => {
      try {
        pcRef.current = createPeerConnection();

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => pcRef.current.addTrack(track, stream));
        localAudioRef.current.srcObject = stream;

        await setupCall();
      } catch (error) {
        console.error('Error setting up call:', error);
        setStatus('Call failed');
      }
    };

    start();

    return () => {
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      deleteDoc(doc(db, 'calls', callId));
    };
  }, [callId]);

  const handleEndCall = () => {
    if (pcRef.current) {
      pcRef.current.close();
    }
    deleteDoc(doc(db, 'calls', callId));
    navigate(-1);
  };

  return (
    <div className="call-container">
      <h2>{status}</h2>
      <audio ref={localAudioRef} autoPlay muted />
      <audio ref={remoteAudioRef} autoPlay />
      <button className="end-call-btn" onClick={handleEndCall}>End Call</button>

      <style jsx="true">{`
        .call-container {
          position: fixed;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 2rem;
          background-color: rgba(0, 0, 0, 0.4);
          backdrop-filter: blur(10px);
          color: #fff;
          z-index: 999;
        }

        h2 {
          font-size: 1.5rem;
          margin-bottom: 2rem;
        }

        .end-call-btn {
          margin-top: 2rem;
          padding: 12px 28px;
          background-color: crimson;
          color: #fff;
          border: none;
          border-radius: 8px;
          font-size: 1rem;
          cursor: pointer;
          transition: background 0.3s ease;
        }

        .end-call-btn:hover {
          background-color: darkred;
        }

        audio {
          display: none;
        }
      `}</style>
    </div>
  );
};

export default CallPage;
