import React, { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import "../styles/VoiceChat.css";

const SOCKET_URL = process.env.REACT_APP_API_BASE || "http://localhost:5000";

const VoiceChat = () => {
  const [isMicOn, setIsMicOn] = useState(true);
  const [users, setUsers] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const localStreamRef = useRef(null);
  const peerConnectionsRef = useRef({});
  const socketRef = useRef(null);

  useEffect(() => {
    socketRef.current = io(SOCKET_URL);

    const initVoiceChat = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            sampleRate: 44100
          }
        });
        localStreamRef.current = stream;
        setIsConnected(true);
        
        // Emit user join event
        socketRef.current.emit("user-joined");
      } catch (err) {
        console.error("Error accessing microphone:", err);
        alert("Microphone access is required for voice chat. Please allow microphone permissions.");
      }
    };

    initVoiceChat();

    // Handle signaling events
    socketRef.current.on("user-joined", userId => {
      if (userId !== socketRef.current.id) {
        setUsers(prev => [...prev, userId]);
        createPeerConnection(userId);
      }
    });

    socketRef.current.on("offer", async (offer, userId) => {
      try {
        const peerConnection = createPeerConnection(userId);
        await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        socketRef.current.emit("answer", answer, userId);
      } catch (error) {
        console.error("Error handling offer:", error);
      }
    });

    socketRef.current.on("answer", async (answer, userId) => {
      try {
        const peerConnection = peerConnectionsRef.current[userId];
        if (peerConnection) {
          await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
        }
      } catch (error) {
        console.error("Error handling answer:", error);
      }
    });

    socketRef.current.on("ice-candidate", async (candidate, userId) => {
      try {
        const peerConnection = peerConnectionsRef.current[userId];
        if (peerConnection) {
          await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
        }
      } catch (error) {
        console.error("Error adding ICE candidate:", error);
      }
    });

    socketRef.current.on("user-left", userId => {
      setUsers(prev => prev.filter(id => id !== userId));
      if (peerConnectionsRef.current[userId]) {
        peerConnectionsRef.current[userId].close();
        delete peerConnectionsRef.current[userId];
      }
    });

    return () => {
      socketRef.current.disconnect();
      Object.values(peerConnectionsRef.current).forEach(pc => pc.close());
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const createPeerConnection = (userId) => {
    const configuration = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    };

    const peerConnection = new RTCPeerConnection(configuration);
    peerConnectionsRef.current[userId] = peerConnection;

    // Add local stream to peer connection
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStreamRef.current);
      });
    }

    peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        socketRef.current.emit("ice-candidate", event.candidate, userId);
      }
    };

    peerConnection.ontrack = (event) => {
      const audioElement = document.createElement("audio");
      audioElement.srcObject = event.streams[0];
      audioElement.autoplay = true;
      audioElement.controls = false;
      audioElement.style.display = 'none';
      document.body.appendChild(audioElement);
    };

    peerConnection.onconnectionstatechange = () => {
      console.log(`Connection state with ${userId}:`, peerConnection.connectionState);
    };

    // Create offer for the new peer
    peerConnection.createOffer()
      .then(offer => peerConnection.setLocalDescription(offer))
      .then(() => {
        socketRef.current.emit("offer", peerConnection.localDescription, userId);
      })
      .catch(error => console.error("Error creating offer:", error));

    return peerConnection;
  };

  const toggleMic = () => {
    if (localStreamRef.current) {
      const newState = !isMicOn;
      setIsMicOn(newState);
      localStreamRef.current.getAudioTracks().forEach(track => {
        track.enabled = newState;
      });
    }
  };

  return (
    <div className="voice-chat">
      <div className="voice-chat__header">
        <h3>Voice Chat</h3>
        <span className={`status ${isConnected ? 'connected' : 'disconnected'}`}>
          ● {isConnected ? 'Connected' : 'Disconnected'}
        </span>
      </div>
      
      <button 
        onClick={toggleMic} 
        className={`mic-button ${isMicOn ? 'mic-on' : 'mic-off'}`}
      >
        {isMicOn ? '🔊 Mute' : '🔇 Unmute'}
      </button>
      
      {users.length > 0 && (
        <div className="users-list">
          <h4>Connected Users:</h4>
          <ul>
            {users.map(user => (
              <li key={user} className="user-item">
                <span className="user-status">●</span>
                User {user.substring(0, 6)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default VoiceChat;
