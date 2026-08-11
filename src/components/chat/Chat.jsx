import React, { useEffect, useRef, useState } from 'react';
import './chat.css';
import EmojiPicker from 'emoji-picker-react';
import { arrayUnion, doc, onSnapshot, updateDoc, getDoc, setDoc, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useChatStore } from '../../lib/chatStore';
import { useUserStore } from '../../lib/userStore';
import Detail from '../detail/Detail';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
// Import getDatabase and ref from Firebase Realtime Database
import { getDatabase, ref, onDisconnect } from 'firebase/database';


const Chat = ({ setShowDetail, setShowChatList }) => {
    const [chat, setChat] = useState(null);
    const [open, setOpen] = useState(false);
    const [text, setText] = useState('');
    const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
    const [showDetailsMobile, setShowDetailsMobile] = useState(false);
    const [otherUserStatusModalOpen, setOtherUserStatusModalOpen] = useState(false);

    // State for profile picture preview
    const [showProfilePreview, setShowProfilePreview] = useState(false);
    // New state to hold the data for the currently previewed profile (avatar and username)
    const [previewProfileData, setPreviewProfileData] = useState(null); 


    const [mediaPreview, setMediaPreview] = useState({ file: null, url: null, type: null, name: null });
    const [uploadingMedia, setUploadingMedia] = useState(0);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [pendingMedia, setPendingMedia] = useState([]);

    const [callIncoming, setCallIncoming] = useState(null);
    const [inCall, setInCall] = useState(false);
    const [audioOutputDevices, setAudioOutputDevices] = useState([]);
    const [selectedAudioOutput, setSelectedAudioOutput] = useState(null);

    const { currentUser } = useUserStore();
    const { chatId, user, isCurrentUserBlocked, isReceiverBlocked, resetChat } = useChatStore();

    const [otherUserOnline, setOtherUserOnline] = useState(false);
    const [otherUserLastSeen, setOtherUserLastSeen] = useState(null);

    // State for image actions
    const [activeImage, setActiveImage] = useState(null); // Stores the URL of the image being interacted with

    const endRef = useRef(null);
    const localAudioRef = useRef(null);
    const remoteAudioRef = useRef(null);
    const localVideoRef = useRef(null);
    const remoteVideoRef = useRef(null);
    const pcRef = useRef(null);
    const ringtoneRef = useRef(null);

    const navigate = useNavigate();

    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth <= 768);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [chat, pendingMedia]);

    useEffect(() => {
        if (!chatId) return;
        const unSub = onSnapshot(doc(db, 'chats', chatId), (res) => {
            setChat(res.data());
        });
        return () => unSub();
    }, [chatId]);

    // This useEffect observes the other user's status (Firestore)
    useEffect(() => {
        if (!user?.id) return;

        const userDocRef = doc(db, 'users', user.id);
        const unsub = onSnapshot(userDocRef, (docSnap) => {
            if (docSnap.exists()) {
                const userData = docSnap.data();
                setOtherUserOnline(userData.isOnline || false);
                setOtherUserLastSeen(userData.lastSeen || null);
            }
        });

        return () => unsub();
    }, [user?.id]);

    // This useEffect manages the current user's online status (Firestore and Realtime DB)
    useEffect(() => {
        if (!currentUser?.id) return;

        const userDocRef = doc(db, 'users', currentUser.id); // Firestore reference
        const rtDb = getDatabase(); // Get Realtime Database instance
        const userStatusRTDbRef = ref(rtDb, `status/${currentUser.id}`); // Realtime DB reference for status

        // 1. Set online status immediately on mount/login
        const setOnline = async () => {
            await updateDoc(userDocRef, {
                isOnline: true,
                lastSeen: serverTimestamp()
            }).catch(console.error);
        };

        // 2. Set offline status on 'beforeunload' (best effort)
        const setOfflineOnUnload = async () => {
            // Note: This might not always complete, especially on abrupt browser closures.
            // onDisconnect below is more reliable.
            await updateDoc(userDocRef, {
                isOnline: false,
                lastSeen: serverTimestamp()
            }).catch(console.error);
        };

        // 3. Set up onDisconnect for Realtime Database (MOST RELIABLE)
        const setupOnDisconnect = async () => {
            try {
                // Set initial status in Realtime DB as well
                await set(userStatusRTDbRef, {
                    isOnline: true,
                    lastSeen: serverTimestamp(),
                    // Consider adding a 'sessionStartTime' for debugging/analytics if needed
                });

                // When the client disconnects, update the status in Realtime DB
                // This will happen automatically on browser close/network loss
                await onDisconnect(userStatusRTDbRef).set({
                    isOnline: false,
                    lastSeen: serverTimestamp()
                });

                // Also update Firestore when disconnected from Realtime DB (optional, but good for consistency)
                await onDisconnect(userStatusRTDbRef).update({
                    isOnline: false,
                    lastSeen: serverTimestamp() // This timestamp will be from Realtime DB, might differ slightly
                });


            } catch (error) {
                console.error("Error setting up onDisconnect:", error);
            }
        };

        // Initial setup calls
        setOnline(); // Set online in Firestore
        setupOnDisconnect(); // Set up Realtime DB presence

        // Keep-alive heartbeat (update Firestore regularly)
        const onlineInterval = setInterval(setOnline, 60 * 1000); // Every 60 seconds

        // Event listener for browser closure/navigation
        window.addEventListener('beforeunload', setOfflineOnUnload);

        // Cleanup function
        return () => {
            clearInterval(onlineInterval);
            window.removeEventListener('beforeunload', setOfflineOnUnload);
            // On component unmount (e.g., user logs out explicitly), set offline immediately
            // This also ensures onDisconnect is cancelled if the user explicitly logs out
            const cancelOnDisconnect = async () => {
                try {
                    // Cancel the onDisconnect operation and set offline immediately in Realtime DB
                    await onDisconnect(userStatusRTDbRef).cancel();
                    await set(userStatusRTDbRef, {
                        isOnline: false,
                        lastSeen: serverTimestamp()
                    });
                    // Also update Firestore on explicit logout/unmount
                    await updateDoc(userDocRef, {
                        isOnline: false,
                        lastSeen: serverTimestamp()
                    }).catch(console.error);
                } catch (error) {
                    console.error("Error cancelling onDisconnect or setting offline:", error);
                }
            };
            cancelOnDisconnect();
        };
    }, [currentUser?.id]); // Dependency array includes currentUser.id

    useEffect(() => {
        if (!chatId || !user?.id || isCurrentUserBlocked || isReceiverBlocked || !chat) {
            return;
        }

        const markMessagesAsSeen = async () => {
            const chatDocRef = doc(db, 'chats', chatId);
            const chatSnapshot = await getDoc(chatDocRef);

            if (chatSnapshot.exists()) {
                const chatData = chatSnapshot.data();
                let needsUpdate = false;
                const updatedMessages = chatData.messages.map(message => {
                    if (message.senderId === user.id && !message.isSeen) {
                        needsUpdate = true;
                        return { ...message, isSeen: true };
                    }
                    return message;
                });

                if (needsUpdate) {
                    try {
                        await updateDoc(chatDocRef, {
                            messages: updatedMessages,
                        });
                        console.log(`Chat ${chatId}: Messages from ${user.username} marked as seen.`);
                    } catch (error) {
                        console.error("Error marking messages as seen:", error);
                    }
                }
            }
        };

        markMessagesAsSeen();

    }, [chatId, chat?.messages, user?.id, isCurrentUserBlocked, isReceiverBlocked, chat]);

    useEffect(() => {
        if (!chatId || !user?.id || !currentUser?.id) {
            return;
        }

        const markUserChatAsSeen = async () => {
            const userChatsRef = doc(db, 'userchats', currentUser.id);
            const userChatsSnap = await getDoc(userChatsRef);

            if (userChatsSnap.exists()) {
                const userChatsData = userChatsSnap.data();
                const chatIndex = userChatsData.chats.findIndex(c => c.chatId === chatId);

                if (chatIndex !== -1 && !userChatsData.chats[chatIndex].isSeen) {
                    const updatedChats = userChatsData.chats.map((c, index) => {
                        if (index === chatIndex) {
                            return { ...c, isSeen: true };
                        }
                        return c;
                    });
                    try {
                        await updateDoc(userChatsRef, { chats: updatedChats });
                        console.log(`UserChat ${chatId} for ${currentUser.id} marked as seen.`);
                    } catch (error) {
                        console.error("Error updating userchats 'isSeen' status:", error);
                    }
                }
            }
        };

        markUserChatAsSeen();
    }, [chatId, currentUser?.id, user?.id]);

    useEffect(() => {
        if (!chatId) return;
        const callRef = doc(db, 'calls', chatId);
        const unsub = onSnapshot(callRef, async (snapshot) => {
            const callData = snapshot.data();
            if (callData?.type === 'offer' && callData?.to === currentUser.id && !inCall) {
                setCallIncoming(callData);
            } else if (callData?.type === 'answer' && callData?.from === user.id && !inCall) {
                if (pcRef.current && pcRef.current.remoteDescription === null) {
                    await pcRef.current.setRemoteDescription(new RTCSessionDescription(callData.answer));
                    setInCall(true);
                }
            } else if (!callData && inCall) {
                endCall();
            }
        });
        return () => unsub();
    }, [chatId, currentUser.id, inCall]);

    useEffect(() => {
        if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
            navigator.mediaDevices.enumerateDevices().then((devices) => {
                const outputs = devices.filter(d => d.kind === 'audiooutput');
                setAudioOutputDevices(outputs);
                if (outputs.length > 0) setSelectedAudioOutput(outputs[0].deviceId);
            }).catch(console.error);
        }
    }, []);

    useEffect(() => {
        if (remoteAudioRef.current && selectedAudioOutput) {
            if (typeof remoteAudioRef.current.setSinkId === 'function') {
                remoteAudioRef.current.setSinkId(selectedAudioOutput).catch(console.warn);
            }
        }
    }, [selectedAudioOutput]);

    useEffect(() => {
        if (callIncoming) {
            ringtoneRef.current?.play().catch(() => { });
        } else {
            if (ringtoneRef.current) {
                ringtoneRef.current.pause();
                ringtoneRef.current.currentTime = 0;
            }
        }
    }, [callIncoming]);

    const [showScrollBtn, setShowScrollBtn] = useState(false);

    useEffect(() => {
        const container = document.querySelector('.center');
        if (!container) return;

        const handleScroll = () => {
            const threshold = 150;
            const atBottom = container.scrollHeight - container.scrollTop - container.clientHeight < threshold;
            setShowScrollBtn(!atBottom);
        };

        container.addEventListener('scroll', handleScroll);
        return () => container.removeEventListener('scroll', handleScroll);
    }, [chat, pendingMedia]);

    const scrollToBottom = () => {
        endRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const linkify = (text) => {
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        const parts = text.split(urlRegex);
        return parts.map((part, i) =>
            urlRegex.test(part) ? (
                <a key={i} href={part} target="_blank" rel="noreferrer" style={{ color: 'white' }}>
                    {part}
                </a>
            ) : part
        );
    };

    const handleEmoji = (e) => {
        setText((prev) => prev + e.emoji);
        setOpen(false);
    };

    const handleMedia = (e, mediaType) => {
        const file = e.target.files[0];
        if (file) {
            if (mediaType === 'image' && !file.type.startsWith('image/')) {
                alert('Please select an image file.');
                e.target.value = null;
                return;
            }
            if (mediaType === 'video' && !file.type.startsWith('video/')) {
                alert('Please select a video file.');
                e.target.value = null;
                return;
            }
            if (mediaType === 'document') {
                const MAX_DOCUMENT_SIZE_MB = 20;
                if (file.size > MAX_DOCUMENT_SIZE_MB * 1024 * 1024) {
                    alert(`Document size exceeds the ${MAX_DOCUMENT_SIZE_MB}MB limit.`);
                    e.target.value = null;
                    return;
                }
            }

            setMediaPreview({
                file: file,
                url: URL.createObjectURL(file),
                type: mediaType,
                name: file.name,
            });
            e.target.value = null;
        }
    };

    const uploadFileToCloudinary = async (file, type) => {
        let preset;
        switch (type) {
            case 'image':
                preset = 'hello-melo-preset';
                break;
            case 'video':
                preset = 'hello-melo-video-preset';
                break;
            case 'document':
                preset = 'hello-melo-document-preset';
                break;
            default:
                throw new Error('Unsupported media type for Cloudinary upload.');
        }

        const formData = new FormData();
        formData.append('file', file);
        formData.append('upload_preset', preset);

        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('POST', 'https://api.cloudinary.com/v1_1/dibmd19st/upload', true);

            xhr.upload.onprogress = (event) => {
                if (event.lengthComputable) {
                    setUploadProgress(Math.round((event.loaded * 100) / event.total));
                }
            };

            xhr.onload = () => {
                if (xhr.status === 200) {
                    const response = JSON.parse(xhr.responseText);
                    resolve(response.secure_url);
                } else {
                    reject(new Error(`Upload failed with status ${xhr.status}: ${xhr.statusText} - ${xhr.responseText}`));
                }
            };

            xhr.onerror = () => reject(new Error('Network error during upload'));
            xhr.send(formData);
        });
    };

    const handleSendMedia = async () => {
        if (!mediaPreview.file) return;

        setUploadingMedia(true);
        const tempId = Date.now().toString();

        let mediaKey;
        let fileName = null;
        if (mediaPreview.type === 'image') {
            mediaKey = 'img';
        } else if (mediaPreview.type === 'video') {
            mediaKey = 'video';
        } else if (mediaPreview.type === 'document') {
            mediaKey = 'documentUrl';
            fileName = mediaPreview.file.name;
        } else {
            console.error("Unknown media type:", mediaPreview.type);
            setUploadingMedia(false);
            setUploadProgress(0);
            return;
        }

        setPendingMedia(prev => [
            ...prev,
            {
                id: tempId,
                senderId: currentUser.id,
                [mediaKey]: mediaPreview.url,
                ...(fileName && { fileName: fileName }),
                createdAt: new Date(),
                status: 'pending',
                text: `Uploading ${mediaPreview.type}...`,
                type: mediaPreview.type,
            },
        ]);
        setMediaPreview({ file: null, url: null, type: null, name: null });

        try {
            const mediaUrl = await uploadFileToCloudinary(mediaPreview.file, mediaPreview.type);

            const messageData = {
                senderId: currentUser.id,
                text: '',
                createdAt: new Date(),
                isDelivered: true,
                isSeen: false,
                type: mediaPreview.type,
                [mediaKey]: mediaUrl,
            };

            if (mediaPreview.type === 'document') {
                messageData.fileName = fileName;
            }

            await updateDoc(doc(db, 'chats', chatId), {
                messages: arrayUnion(messageData),
            });

            setPendingMedia(prev => {
                const updated = prev.filter(msg => msg.id !== tempId);
                const tempMsg = prev.find(msg => msg.id === tempId);
                if (tempMsg && tempMsg.url) {
                    URL.revokeObjectURL(tempMsg.url);
                }
                return updated;
            });

            await updateLastMessage(`[${mediaPreview.type.charAt(0).toUpperCase() + mediaPreview.type.slice(1)}]`);
        } catch (err) {
            console.error('Media send error:', err);
            setPendingMedia(prev =>
                prev.map(msg =>
                    msg.id === tempId ? { ...msg, status: 'failed', text: `Upload failed: ${err.message}` } : msg
                )
            );
            alert("Failed to send media. Please try again.");
        } finally {
            setUploadingMedia(false);
            setUploadProgress(0);
        }
    };

    const handleCancelMedia = () => {
        if (mediaPreview.url) {
            URL.revokeObjectURL(mediaPreview.url);
        }
        setMediaPreview({ file: null, url: null, type: null, name: null });
    };

    const handleSend = async () => {
        if (text.trim() === '' || isCurrentUserBlocked || isReceiverBlocked) return;

        try {
            const messageData = {
                senderId: currentUser.id,
                text: text,
                createdAt: new Date(),
                isDelivered: true, // Set to true as it's about to be sent
                isSeen: false,
                type: 'text',
            };

            // 1. Add the new message to the 'chats' collection
            await updateDoc(doc(db, 'chats', chatId), {
                messages: arrayUnion(messageData),
            });

            // 2. Update the 'userchats' for both users
            // This uses your existing function to set the last message
            await updateLastMessage(text);

            // 3. Clear the input field
            setText('');

        } catch (err) {
            console.error("Error sending message:", err);
            // You could add some user-facing error handling here if you want
        }
    };


    const updateLastMessage = async (msg) => {
        const userIDs = [currentUser.id, user.id];
        for (const id of userIDs) {
            const userChatsRef = doc(db, 'userchats', id);
            const userChatsSnapshot = await getDoc(userChatsRef);
            if (userChatsSnapshot.exists()) {
                const userChatsData = userChatsSnapshot.data();
                const chatIndex = userChatsData.chats.findIndex(c => c.chatId === chatId);
                if (chatIndex !== -1) {
                    const updatedChats = userChatsData.chats.map((c, index) => {
                        if (index === chatIndex) {
                            let lastMessageText = msg;
                            if (msg === '[Image]') {
                                lastMessageText = '📷 Image';
                            } else if (msg === '[Video]') {
                                lastMessageText = '📹 Video';
                            } else if (msg === '[Document]') {
                                lastMessageText = '📄 Document';
                            }
                            return {
                                ...c,
                                lastMessage: lastMessageText,
                                isSeen: id === currentUser.id,
                                updatedAt: Timestamp.now(),
                            };
                        }
                        return c;
                    });
                    await updateDoc(userChatsRef, { chats: updatedChats });
                }
            }
        }
    };

    const createPeerConnection = () => {
        const pc = new RTCPeerConnection({
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
            ],
        });

        pc.ontrack = (event) => {
            if (event.track.kind === 'audio') {
                remoteAudioRef.current.srcObject = event.streams[0];
            } else if (event.track.kind === 'video') {
                remoteVideoRef.current.srcObject = event.streams[0];
            }
        };

        pc.onicecandidate = async (event) => {
            if (event.candidate) {
                await updateDoc(doc(db, 'calls', chatId), {
                    iceCandidates: arrayUnion(event.candidate.toJSON()),
                });
            }
        };

        return pc;
    };

    const startCall = async (callType = 'audio') => {
        if (inCall || callIncoming) {
            console.warn("Already in a call or an incoming call is present.");
            return;
        }

        pcRef.current = createPeerConnection();

        try {
            const mediaConstraints = callType === 'video' ? { audio: true, video: true } : { audio: true, video: false };
            const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints);

            stream.getTracks().forEach((track) => pcRef.current.addTrack(track, stream));

            localAudioRef.current.srcObject = stream;
            if (callType === 'video') {
                localVideoRef.current.srcObject = stream;
            }

            const offer = await pcRef.current.createOffer();
            await pcRef.current.setLocalDescription(offer);

            await setDoc(doc(db, 'calls', chatId), {
                type: 'offer',
                from: currentUser.id,
                to: user.id,
                offer: offer.toJSON(),
                callType: callType,
                createdAt: serverTimestamp(),
                iceCandidates: [],
            });

            setInCall(true);

            const unsubCallUpdates = onSnapshot(doc(db, 'calls', chatId), async (snap) => {
                const data = snap.data();
                if (data) {
                    if (data.answer && pcRef.current && pcRef.current.remoteDescription?.type !== 'answer') {
                        await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
                    }
                    if (data.iceCandidates && data.iceCandidates.length > 0) {
                        for (const candidate of data.iceCandidates) {
                            try {
                                if (candidate.sdpMid && candidate.sdpMLineIndex !== undefined) {
                                    await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
                                }
                            } catch (e) {
                                console.error('Error adding received ICE candidate:', e);
                            }
                        }
                        await updateDoc(doc(db, 'calls', chatId), { iceCandidates: [] });
                    }
                }
            });

            return () => unsubCallUpdates();
        } catch (error) {
            console.error('Error starting call:', error);
            endCall();
            alert("Failed to start call. Please ensure camera/microphone permissions are granted.");
        }
    };

    const answerCall = async () => {
        if (!callIncoming) return;

        pcRef.current = createPeerConnection();

        try {
            const mediaConstraints = callIncoming.callType === 'video' ? { audio: true, video: true } : { audio: true, video: false };
            const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints);

            stream.getTracks().forEach((track) => pcRef.current.addTrack(track, stream));

            localAudioRef.current.srcObject = stream;
            if (callIncoming.callType === 'video') {
                localVideoRef.current.srcObject = stream;
            }

            await pcRef.current.setRemoteDescription(new RTCSessionDescription(callIncoming.offer));

            const answer = await pcRef.current.createAnswer();
            await pcRef.current.setLocalDescription(answer);

            await updateDoc(doc(db, 'calls', chatId), { answer: answer.toJSON() });

            if (callIncoming.iceCandidates && callIncoming.iceCandidates.length > 0) {
                for (const candidate of callIncoming.iceCandidates) {
                    try {
                        if (candidate.sdpMid && candidate.sdpMLineIndex !== undefined) {
                            await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
                        }
                    } catch (e) {
                        console.error('Error adding initial ICE candidate:', e);
                    }
                }
                await updateDoc(doc(db, 'calls', chatId), { iceCandidates: [] });
            }

            setInCall(true);
            setCallIncoming(null);

        } catch (error) {
            console.error('Error answering call:', error);
            setCallIncoming(null);
            alert("Failed to answer call. Please ensure camera/microphone permissions are granted.");
        }
    };
    const endCall = async () => {
        if (pcRef.current) {
            pcRef.current.getSenders().forEach(sender => {
                if (sender.track) {
                    sender.track.stop();
                }
            });
            if (localAudioRef.current?.srcObject) {
                localAudioRef.current.srcObject.getTracks().forEach(track => track.stop());
                localAudioRef.current.srcObject = null;
            }
            if (localVideoRef.current?.srcObject) {
                localVideoRef.current.srcObject.getTracks().forEach(track => track.stop());
                localVideoRef.current.srcObject = null;
            }
            pcRef.current.close();
            pcRef.current = null;
        }
        setInCall(false);
        setCallIncoming(null);
        await deleteDoc(doc(db, 'calls', chatId)).catch(console.error);
    };

    const isStatusActive = (status) => {
        if (!status || !status.timestamp) return false;
        const twentyFourHoursAgo = Date.now() - (24 * 60 * 60 * 1000);
        return status.timestamp.toMillis() > twentyFourHoursAgo;
    };

    const formatLastSeen = (timestamp) => {
        if (!timestamp) return '';
        const date = timestamp instanceof Timestamp ? timestamp.toDate() : new Date(timestamp);
        const now = new Date();
        const diffSeconds = Math.floor((now - date) / 1000);
        const diffMinutes = Math.floor(diffSeconds / 60);
        const diffHours = Math.floor(diffMinutes / 60);
        const diffDays = Math.floor(diffHours / 24);

        if (diffSeconds < 60) {
            return 'Last seen just now';
        } else if (diffMinutes < 60) {
            return `Last seen ${diffMinutes} minute${diffMinutes === 1 ? '' : 's'} ago`;
        } else if (diffHours < 24) {
            return `Last seen ${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
        } else if (diffDays === 1) {
            return `Last seen yesterday at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        } else if (diffDays < 7) {
            return `Last seen ${date.toLocaleDateString([], { weekday: 'short' })} at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        } else {
            return `Last seen on ${date.toLocaleDateString()}`;
        }
    };


    const getDateLabel = (date) => {
        const now = new Date();
        const msgDate = date instanceof Date ? date : date.toDate();
        const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const msgMidnight = new Date(msgDate.getFullYear(), msgDate.getMonth(), msgDate.getDate());
        const diffDays = Math.floor((nowMidnight - msgMidnight) / (1000 * 60 * 60 * 24));
        if (diffDays === 0) return 'TODAY';
        if (diffDays === 1) return 'YESTERDAY';
        return msgDate.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).toUpperCase();
    };

    const formatTime = (date) => {
        const msgDate = date instanceof Date ? date : date.toDate();
        return msgDate.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    };

    let lastDateLabel = null;

    // Modified handler for clicking the profile picture to set the data for the preview
    const handleProfilePicClick = (avatarUrl, username) => {
        // Only show preview if there's an avatar and the receiver is not blocked (for the header avatar)
        // For message avatars, we pass the specific sender's data directly
        if (avatarUrl && !isReceiverBlocked) { // isReceiverBlocked check is primarily for the header
            setPreviewProfileData({ avatar: avatarUrl, username: username });
            setShowProfilePreview(true);
        }
    };

    // --- New functions for image sharing/saving ---
    const handleShareImage = async (imageUrl) => {
        if (navigator.share) {
            try {
                const response = await fetch(imageUrl);
                const blob = await response.blob();
                const file = new File([blob], 'shared-image.png', { type: blob.type });

                await navigator.share({
                    files: [file],
                    title: 'Shared Image from Chat',
                    text: 'Check out this image!',
                });
                console.log('Image shared successfully');
            } catch (error) {
                console.error('Error sharing image:', error);
                alert('Failed to share image. Please try saving it instead.');
            }
        } else {
            // Fallback for browsers that don't support Web Share API
            alert('Your browser does not support sharing files directly. The image will be downloaded instead.');
            handleSaveImage(imageUrl);
        }
    };

    const handleSaveImage = (imageUrl) => {
        const link = document.createElement('a');
        link.href = imageUrl;
        link.download = 'chat-image.png'; // You can make this dynamic if image names are available
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        console.log('Image downloaded:', imageUrl);
    };

    const handleKeyDown = (e) => {
    // We only care about the Enter key
    if (e.key === 'Enter') {
        // If Shift + Enter is pressed, do nothing. This allows a new line.
        if (e.shiftKey) {
            return;
        }

        // If only Enter is pressed, prevent the default behavior (new line)
        // and send the message.
        e.preventDefault();
        handleSend();
    }
};
    // --- End of new functions ---

    if (!chatId) return <div className="chat empty"><p>Select a user to start chatting</p></div>;

    return (
        <>
            <div className="chat">
                <div className="top">
                    {isMobile && (
                        <ArrowLeft
                            className="back-button"
                            onClick={() => {
                                resetChat();
                                setShowChatList(true);
                            }}
                        />
                    )}
                    <div className="user">
                        <img
                            src={isReceiverBlocked ? './avatar.png' : user?.avatar || './avatar.png'}
                            alt="User Avatar"
                            // Pass user.avatar and user.username to the handler
                            onClick={() => handleProfilePicClick(user?.avatar, user?.username)}
                            style={{ cursor: user?.avatar && !isReceiverBlocked ? 'pointer' : 'default' }}
                        />
                        <div className="texts">
                            <span>{isReceiverBlocked ? 'Blocked user' : user?.username || 'User'}</span>
                            <p className="user-status-text">
                                {isReceiverBlocked ? 'Blocked' : (otherUserOnline ? 'Online' : (otherUserLastSeen ? formatLastSeen(otherUserLastSeen) : 'Offline'))}
                            </p>
                        </div>
                    </div>
                    <div className="icons">
                        <img
                            src="./phone.png"
                            alt="Call"
                            onClick={() => startCall('audio')}
                            title="Voice Call"
                            disabled={isCurrentUserBlocked || isReceiverBlocked || inCall}
                        />
                        <img
                            src="./video.png"
                            alt="Video Call"
                            onClick={() => startCall('video')}
                            title="Video Call"
                            disabled={isCurrentUserBlocked || isReceiverBlocked || inCall}
                        />
                        <img
                            src="./status.png"
                            alt="Status"
                            onClick={() => setOtherUserStatusModalOpen(true)}
                            title={`${user?.username}'s Status`}
                        />
                        <img src="./info.png" alt="Info" onClick={() => isMobile ? setShowDetailsMobile(true) : setShowDetail(prev => !prev)} />
                    </div>
                </div>

                <div className="center">
                    {[...(chat?.messages || []), ...pendingMedia]
                        .sort((a, b) => (a.createdAt instanceof Date ? a.createdAt.getTime() : a.createdAt.toMillis()) - (b.createdAt instanceof Date ? b.createdAt.getTime() : b.createdAt.toMillis()))
                        .map((message, i) => {
                            if (!message.createdAt) return null;

                            const msgDate = message.createdAt instanceof Date ? message.createdAt : message.createdAt.toDate();
                            const dateLabel = getDateLabel(msgDate);
                            const showDateLabel = dateLabel !== lastDateLabel;
                            if (showDateLabel) lastDateLabel = dateLabel;

                            // Determine which user's avatar and username to show based on senderId
                            const senderAvatar = message.senderId === user.id ? user.avatar : currentUser.avatar;
                            const senderUsername = message.senderId === user.id ? user.username : currentUser.username;

                            return (
                                <React.Fragment key={message.id || i}>
                                    {showDateLabel && <div className="date-separator"><span>{dateLabel}</span></div>}

                                    <div
                                        className={message.senderId === currentUser?.id ? 'message own' : 'message'}
                                        onMouseEnter={() => message.img && setActiveImage(message.img)}
                                        onMouseLeave={() => message.img && setActiveImage(null)}
                                    >
                                        <img
                                            src={senderAvatar || './avatar.png'}
                                            alt="Message Sender Avatar"
                                            // Add onClick for message avatars here
                                            onClick={() => handleProfilePicClick(senderAvatar, senderUsername)}
                                            style={{ cursor: senderAvatar ? 'pointer' : 'default' }}
                                        />
                                        <div className="texts">
                                            {message.img && (
                                                <div className="image-container-with-actions">
                                                    <img src={message.img} alt="sent-img" className={`chat-image-v2 ${message.status === 'pending' ? 'pending-media' : ''}`} />
                                                    {activeImage === message.img && message.status !== 'pending' && (
                                                        <div className="image-actions">
                                                            <button
                                                                onClick={() => handleShareImage(message.img)}
                                                                title="Share Image"
                                                            >
                                                                <img src="./share.png" alt="Share" className="action-icon" />
                                                            </button>
                                                            <button
                                                                onClick={() => handleSaveImage(message.img)}
                                                                title="Save Image"
                                                            >
                                                                <img src="./downloads.png" alt="Save" className="action-icon" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                            {message.video && (
                                                <div className="video-message-wrapper">
                                                    <video src={message.video} controls className={`chat-video-v2 ${message.status === 'pending' ? 'pending-media' : ''}`} />
                                                </div>
                                            )}
                                            {message.documentUrl && (
                                                <a
                                                    href={message.documentUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className={`chat-document-link ${message.status === 'pending' ? 'pending-media' : ''}`}
                                                >
                                                    <div className="document-display">
                                                        <img src="./document.png" alt="Document Icon" className="document-icon" />
                                                        <span>{message.fileName || 'Document'}</span>
                                                    </div>
                                                </a>
                                            )}
                                            {message.text && <p>{linkify(message.text)}</p>}
                                            {message.status === 'pending' && <span className="pending-status">Sending... ({uploadProgress}%)</span>}
                                            {message.status === 'failed' && <span className="failed-status">Failed to send</span>}
                                            {message.senderId === currentUser?.id && (
                                                <span className="delivery-status">
                                                    {message.isSeen ? 'Seen' : (message.isDelivered ? 'Delivered' : '')}
                                                </span>
                                            )}
                                            <span>{formatTime(msgDate)}</span>
                                        </div>
                                    </div>

                                </React.Fragment>
                            );
                        })}
                    <div ref={endRef}></div>
                </div>

                {showScrollBtn && (
                    <button className="scroll-to-bottom-btn" onClick={scrollToBottom}>
                        ↓ Scroll to Bottom
                    </button>
                )}

                <div className="bottom">
                    {mediaPreview.url && (
                        <div className="media-preview">
                            {mediaPreview.type === 'image' && <img src={mediaPreview.url} alt="Image Preview" />}
                            {mediaPreview.type === 'video' && <video src={mediaPreview.url} controls />}
                            {mediaPreview.type === 'document' && (
                                <div className="document-preview">
                                    <img src="./document.png" alt="Document Icon" style={{ width: '50px', height: '50px' }} />
                                    <span>{mediaPreview.name}</span>
                                </div>
                            )}
                            {uploadingMedia && (
                                <div className="upload-progress-bar">
                                    <div className="upload-progress-fill" style={{ width: `${uploadProgress}%` }}></div>
                                    <span className="upload-progress-text">{uploadProgress}%</span>
                                </div>
                            )}
                            <div className="media-preview-actions">
                                <button onClick={handleSendMedia} className="send-media-btn" disabled={uploadingMedia}>
                                    {uploadingMedia ? `Sending (${uploadProgress}%)` : `Send ${mediaPreview.type === 'image' ? 'Image' : mediaPreview.type === 'video' ? 'Video' : 'Document'}`}
                                </button>
                                <button onClick={handleCancelMedia} className="cancel-media-btn" disabled={uploadingMedia}>Cancel</button>
                            </div>
                        </div>
                    )}

                    {!mediaPreview.url && (
                        <>
                            <div className="icons">
                                <label htmlFor="imageFile" className="media-upload-icon-label">
                                    <img src="./img.png" alt="Upload Image" className="media-upload-icon-img" />
                                </label>
                                <input
                                    type="file"
                                    id="imageFile"
                                    style={{ display: 'none' }}
                                    onChange={(e) => handleMedia(e, 'image')}
                                    disabled={isCurrentUserBlocked || isReceiverBlocked || uploadingMedia}
                                    accept="image/*"
                                />

                                <label htmlFor="videoFile" className="media-upload-icon-label">
                                    <img src="./video.png" alt="Upload Video" style={{ width: '24px', height: '24px' }} className="media-upload-icon-img" />
                                </label>
                                <input
                                    type="file"
                                    id="videoFile"
                                    style={{ display: 'none' }}
                                    onChange={(e) => handleMedia(e, 'video')}
                                    disabled={isCurrentUserBlocked || isReceiverBlocked || uploadingMedia}
                                    accept="video/*"
                                />

                                <label htmlFor="documentFile" className="media-upload-icon-label">
                                    <img src="./document.png" alt="Upload Document" style={{ width: '24px', height: '24px' }} className="media-upload-icon-img" />
                                </label>
                                <input
                                    type="file"
                                    id="documentFile"
                                    style={{ display: 'none' }}
                                    onChange={(e) => handleMedia(e, 'document')}
                                    disabled={isCurrentUserBlocked || isReceiverBlocked || uploadingMedia}
                                    accept=".pdf,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx"
                                />
                            </div>

                            <input
    type="text"
    placeholder={isCurrentUserBlocked || isReceiverBlocked || uploadingMedia ? 'You cannot send a message' : 'Type a message...'}
    value={text}
    onChange={(e) => setText(e.target.value)}
    disabled={isCurrentUserBlocked || isReceiverBlocked || uploadingMedia}
    className="my-input"
    onKeyDown={handleKeyDown} // Use the new function here
/>
                            <div className="emoji">
                                <img src="./emoji.png" alt="Emoji" onClick={() => !isCurrentUserBlocked && !isReceiverBlocked && !uploadingMedia && setOpen((prev) => !prev)} />
                                {open && <div className="picker"><EmojiPicker open={open} onEmojiClick={handleEmoji} /></div>}
                            </div>
                            <button className="sendButton" onClick={handleSend} disabled={isCurrentUserBlocked || isReceiverBlocked || text.trim() === '' || uploadingMedia}>
                                Send
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Profile Picture Preview Modal */}
            {showProfilePreview && previewProfileData && (
                <div className="profile-preview-overlay" onClick={() => setShowProfilePreview(false)}>
                    {/* The profile-preview-content itself will now close the modal on click */}
                    <div className="profile-preview-content" onClick={(e) => { e.stopPropagation(); setShowProfilePreview(false); }}> 
                        <img
                            src={previewProfileData.avatar || './avatar.png'} // Use previewProfileData for avatar
                            alt={`${previewProfileData.username}'s Profile Picture`}
                            className="profile-preview-img"
                        />
                        <span className="profile-preview-username">{previewProfileData.username}</span> {/* Use previewProfileData for username */}
                        {/* Removed the explicit close button here */}
                    </div>
                </div>
            )}

            {otherUserStatusModalOpen && (
                <div className='edit-profile-overlay'>
                    <div className="edit-profile-inline status-modal-content">
                        <h3>{user?.username}'s Status</h3>

                        {user?.status && isStatusActive(user.status) ? (
                            <div className="current-status-display">
                                {user.status.type === 'image' ? (
                                    <img src={user.status.url} alt={`${user.username}'s Status`} className="status-preview" />
                                ) : (
                                    <video src={user.status.url} controls className="status-preview" />
                                )}
                                <p className="status-timestamp">
                                    Uploaded: {new Date(user.status.timestamp.toMillis()).toLocaleString()}
                                </p>
                            </div>
                        ) : (
                            <div className="no-status-display">
                                <p>{user?.username} has no active status.</p>
                            </div>
                        )}
                        <button onClick={() => setOtherUserStatusModalOpen(false)} className="cancel-button">Close</button>
                    </div>
                </div>
            )}
            {isMobile && showDetailsMobile && (
                <Detail user={user} chatId={chatId} onClose={() => setShowDetailsMobile(false)} />
            )}
        </>
    );
};

export default Chat;