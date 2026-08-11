import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  where,
} from "firebase/firestore";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { db } from "../../../lib/firebase";
import GroupAdminPanel from "../../../components/list/userInfo/GroupAdminPanel";
import "./groupchat-v2.css";
import "./groupadminpanel.css";
import EmojiPicker from "emoji-picker-react";
import { v4 as uuid } from "uuid";
import { useChatStore } from "../../../lib/chatStore";
import { useUserStore } from "../../../lib/userStore";
import Confetti from "react-confetti";
import { Cloudinary as CloudinaryCore } from 'cloudinary-core';
import { CensorSensor } from 'censor-sensor';
import { moderateContent, summarizeConversation, askAiAssistant } from "../../../lib/gemini";
import {translateText } from "../../../lib/gemini";



const cloudinary = new CloudinaryCore({ cloud_name: 'dibmd19st' });
const filter = new CensorSensor();

const generateShortId = (length = 6) => {
    const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
        result += characters.charAt(Math.floor(Math.random() * characters.length));
    }
    return result;
};


const GroupChatV2 = () => {
  const { groupId: urlGroupId } = useParams();
  const { currentUser, isLoading: isUserLoading } = useUserStore();
  const { changeChat } = useChatStore();
  const navigate = useNavigate();
  const [messages, setMessages] = useState([]);
  const [group, setGroup] = useState(null);
  const [groupIdInput, setGroupIdInput] = useState("");
  const [groupNameInput, setGroupNameInput] = useState("");
  const [error, setError] = useState(null);
  const [joinedGroups, setJoinedGroups] = useState([]);
  const [allGroupsData, setAllGroupsData] = useState({});
  const [membersInfo, setMembersInfo] = useState({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [isCoAdmin, setIsCoAdmin] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [showMembersDropdown, setShowMembersDropdown] = useState(false);
  const [selectedUserForRemoval, setSelectedUserForRemoval] = useState(null);
  const [showRemoveUserModal, setShowRemoveUserModal] = useState(false);
  const [showFilesSection, setShowFilesSection] = useState(false);
  const [mediaPreview, setMediaPreview] = useState({
    url: "",
    type: "",
    name: "",
  });
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadingMedia, setUploadingMedia] = useState(0);
  const [showMediaModal, setShowMediaModal] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [newMessage, setNewMessage] = useState("");
  const messagesEndRef = useRef(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [displayingHomeView, setDisplayingHomeView] = useState(true);
  
  // States for Category Feature
  const [categories, setCategories] = useState([]);
  const [newGroupCategory, setNewGroupCategory] = useState("");
  const [discoverGroups, setDiscoverGroups] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [isLoadingDiscover, setIsLoadingDiscover] = useState(false);

  // Poll state
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [showVotersModal, setShowVotersModal] = useState(false);
  const [selectedPollVoters, setSelectedPollVoters] = useState([]);
  
  // Quiz state
  const [showInteractiveMenu, setShowInteractiveMenu] = useState(false);
  const [showQuizModal, setShowQuizModal] = useState(false);
  const [quizQuestion, setQuizQuestion] = useState("");
  const [quizOptions, setQuizOptions] = useState(["", ""]);
  const [correctAnswerIndex, setCorrectAnswerIndex] = useState(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [answeredQuizzes, setAnsweredQuizzes] = useState({});
  const [quizAnswerStatus, setQuizAnswerStatus] = useState({});
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [isModerating, setIsModerating] = useState(false);
  const [summary, setSummary] = useState(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false); // Used in the AI handler
  const [translatedMessages, setTranslatedMessages] = useState({}); // Stores translations: { messageId: "translated text" }
  const [isTranslating, setIsTranslating] = useState(null); // Tracks which messages
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteLink, setInviteLink] = useState("");

  // Fetch categories for the dropdown and discover section
  useEffect(() => {
    const fetchCategories = async () => {
      const categoriesCollection = collection(db, 'groupCategories');
      const categorySnapshot = await getDocs(categoriesCollection);
      const categoryList = categorySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setCategories(categoryList);
      if (categoryList.length > 0) {
        setNewGroupCategory(categoryList[0].id);
      }
    };
    fetchCategories();
  }, []);

  const handleSummarize = async () => {
  if (!messages || messages.length === 0) {
    alert("There are no messages to summarize.");
    return;
  }

  setIsSummarizing(true);
  setSummary("🧠 Generating summary, please wait..."); // Show a loading message

  try {
    // We will summarize the last 50 messages for this example
    const recentMessages = messages.slice(-50);
    const summaryText = await summarizeConversation(recentMessages);
    setSummary(summaryText);
  } catch (error) {
    console.error("Error generating summary:", error);
    setSummary("Sorry, the summary could not be generated at this time.");
  } finally {
    setIsSummarizing(false);
  }
};

const handleTranslate = async (messageId, originalText) => {
  if (translatedMessages[messageId]) return; // Don't translate if it's already done

  setIsTranslating(messageId); // Show loading indicator for this message
  try {
    // For this example, we'll translate to English.
    // You could make this dynamic based on the current user's language preference.
    const targetLanguage = "English";
    const translatedText = await translateText(originalText, targetLanguage);

    // Store the translation in our state
    setTranslatedMessages(prev => ({
      ...prev,
      [messageId]: translatedText,
    }));
  } catch (error) {
    console.error("Translation failed:", error);
    setTranslatedMessages(prev => ({
      ...prev,
      [messageId]: "Translation failed.",
    }));
  } finally {
    setIsTranslating(null); // Hide loading indicator
  }
};

  const createGroup = async () => {
    if (!groupNameInput.trim() || !newGroupCategory) {
      alert("Please enter a group name and select a category.");
      return;
    }
    const groupId = uuid();
    const shortId = generateShortId();
    try {
      await setDoc(doc(db, "groups", groupId), {
        id: groupId,
        shortId: shortId,
        name: groupNameInput,
        admin: currentUser.id,
        members: [currentUser.id],
        coAdmins: [],
        createdAt: serverTimestamp(),
        categoryId: newGroupCategory, // Saving the category ID
      });

      const userGroupDocRef = doc(db, "userGroups", currentUser.id);
      await setDoc(
        userGroupDocRef,
        {
          groupIds: arrayUnion(groupId),
        },
        { merge: true }
      );

      setJoinedGroups((prev) => [...prev, groupId]);
      setAllGroupsData((prev) => ({
        ...prev,
        [groupId]: {
          name: groupNameInput,
          shortId: shortId
        },
      }));
      setGroupNameInput("");
      setError(null);
      await selectGroup(groupId);
    } catch (err) {
      console.error("Error creating group:", err);
      setError("Failed to create group. Please try again later.");
    }
  };

  const deleteMessages = async (messageIds) => {
  if (!group || !messageIds || messageIds.length === 0) return;
  console.log(`Starting deletion for ${messageIds.length} messages.`);
  
  for (const messageId of messageIds) {
    try {
      const messageRef = doc(db, "groups", group.id, "messages", messageId);
      await deleteDoc(messageRef);
      console.log(`Successfully deleted message: ${messageId}`);
    } catch (error) {
      console.error(`Failed to delete message ${messageId}:`, error);
    }
  }
};

  const joinGroup = async () => {
    if (!groupIdInput.trim()) {
      alert("Please enter a group ID.");
      return;
    }
    try {
      const groupsRef = collection(db, "groups");
      const q = query(groupsRef, where("shortId", "==", groupIdInput));
      const groupSnap = await getDocs(q);
      if (groupSnap.empty) {
        alert("Group not found.");
        return;
      }
      const groupDoc = groupSnap.docs[0];
      const groupDocRef = doc(db, "groups", groupDoc.id);
      const groupData = groupDoc.data();
      if (groupData.members.includes(currentUser.id)) {
        alert("You are already a member of this group.");
        await selectGroup(groupDoc.id);
        return;
      }
      await updateDoc(groupDocRef, {
        members: arrayUnion(currentUser.id),
      });
      const userGroupDocRef = doc(db, "userGroups", currentUser.id);
      await setDoc(userGroupDocRef, {
        groupIds: arrayUnion(groupDoc.id),
      }, { merge: true });

      setJoinedGroups((prev) => [...prev, groupDoc.id]);
      setAllGroupsData((prev) => ({
        ...prev,
        [groupDoc.id]: {
          name: groupData.name,
          shortId: groupData.shortId
        },
      }));
      setGroupIdInput("");
      setError(null);
      await selectGroup(groupDoc.id);
    } catch (err) {
      console.error("Error joining group:", err);
      setError("Failed to join group. Please try again.");
    }
  };


  const selectGroup = async (groupId) => {
    try {
      if (!groupId) {
        setGroup(null);
        setMessages([]);
        messagesEndRef.current = null; // Corrected state assignment for ref
        setDisplayingHomeView(true);
        return;
      }
      const groupDocRef = doc(db, "groups", groupId);
      const groupSnap = await getDoc(groupDocRef);
      if (groupSnap.exists()) {
        const groupData = { id: groupSnap.id, ...groupSnap.data() };
        setGroup(groupData);
        setMessages([]);
        setShowFilesSection(false);
        setError(null);
        setDisplayingHomeView(false);
      } else {
        console.error("Selected group does not exist.");
        setGroup(null);
        setMessages([]);
        setError("Selected group not found.");
        setDisplayingHomeView(true);
      }
    } catch (err) {
      console.error("Error selecting group:", err);
      setError("Failed to load group. Please try again.");
    }
  };


  const handleSelectGroup = (groupId) => {
    selectGroup(groupId);
  };


const handleAskMeloAi = async (question) => {
  if (!group) return;

  // 1. First, moderate the user's question itself
  const isQuestionHarmful = await moderateContent(`@meloai ${question}`);

  // 2. Post the user's question to the chat
  const userMessageData = {
    senderId: currentUser.id,
    timestamp: serverTimestamp(),
    text: `@meloai ${question}`,
    seenBy: [currentUser.id],
    ...(isQuestionHarmful && { selfDestruct: true })
  };
  const userMessageRef = await addDoc(collection(db, "groups", group.id, "messages"), userMessageData);
  const userMessageId = userMessageRef.id;

  // 3. Get the AI's answer
  setIsAiThinking(true);
  let aiMessageId = null;
  try {
    // This calls our new Self-Healing function
    // THIS FUNCTION IN gemini.js MUST BE CORRECTED TO WORK
    const aiResponse = await askAiAssistant(question);

    // 4. Post the AI's response to the chat
    const aiMessageData = {
      senderId: 'melo-ai-assistant',
      timestamp: serverTimestamp(),
      text: aiResponse, // This will now contain the text response or the "Offline" message
      seenBy: [],
      ...(isQuestionHarmful && { selfDestruct: true })
    };
    const aiMessageRef = await addDoc(collection(db, "groups", group.id, "messages"), aiMessageData);
    aiMessageId = aiMessageRef.id;

  } catch (err) {
    console.error("Error getting AI response:", err);
    // If it fails completely, send a fallback message so the UI doesn't freeze
    await addDoc(collection(db, "groups", group.id, "messages"), {
        senderId: 'melo-ai-assistant',
        timestamp: serverTimestamp(),
        text: "System Error: Failed to communicate with AI model.",
        seenBy: []
    });
  } finally {
    setIsAiThinking(false);

    // 5. If the question was harmful, start the self-destruct timer
    if (isQuestionHarmful) {
      const messagesToDelete = [userMessageId, aiMessageId].filter(id => id);
      setTimeout(() => {
        deleteMessages(messagesToDelete);
      }, 7000);
    }
  }
};

const sendMessage = useCallback(async () => {
  const messageText = newMessage.trim();
  if (!messageText) return;
  if (!group) return;

  // Check if the message is an AI command
  if (messageText.toLowerCase().startsWith('@meloai')) {
    const question = messageText.substring(7).trim();
    setNewMessage(""); // Clear the input
    handleAskMeloAi(question); // Use the new handler
    return;
  }

  // --- Normal message sending logic (with moderation) ---
  setIsModerating(true);
  try {
    const isHarmful = await moderateContent(messageText);
    if (isHarmful) {
      alert("Your message contains inappropriate content and was not sent.");
      setNewMessage("");
      return;
    }

    const messageData = {
      senderId: currentUser.id,
      timestamp: serverTimestamp(),
      text: messageText,
      seenBy: [currentUser.id],
    };
    await addDoc(collection(db, "groups", group.id, "messages"), messageData);
    setNewMessage("");
  } catch (err) {
    console.error("Error sending message:", err);
  } finally {
    setIsModerating(false);
  }
}, [group, newMessage, currentUser, handleAskMeloAi]); // Added handleAskMeloAi to dependency array

const handleAiButtonClick = () => {
  const question = prompt("What would you like to ask Melo AI?");
  if (question && question.trim() !== "") {
    handleAskMeloAi(question.trim());
  }
};

  const handleDiscoverCategory = async (categoryId) => {
    // === NEW TOGGLE LOGIC ===
    // If the user clicks the category that is already open, close it.
    if (selectedCategory === categoryId) {
      setSelectedCategory(null);
      setDiscoverGroups([]);
      return; // Stop the function here
    }
    // === END OF NEW LOGIC ===

    // If it's a new category, fetch the groups (this part is the same as before)
    setSelectedCategory(categoryId);
    setIsLoadingDiscover(true);
    setDiscoverGroups([]);
    try {
      const groupsRef = collection(db, "groups");
      const q = query(groupsRef, where("categoryId", "==", categoryId));
      const querySnapshot = await getDocs(q);
      const groupsList = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setDiscoverGroups(groupsList);
    } catch (err) {
      console.error("Error fetching discover groups:", err);
      setError("Failed to load groups for this category.");
    } finally {
      setIsLoadingDiscover(false);
    }
  };

  // The rest of the file is identical to what you sent.
  // Including it all below to ensure you have one complete file to copy.
const handleMedia = (e, mediaType) => {
  const file = e.target.files[0];
  if (file) {
    setMediaPreview({
      file: file,
      url: URL.createObjectURL(file),
      type: mediaType,
      name: file.name,
    });
  }
  e.target.value = null; // Reset file input
};

const handleCancelMedia = () => {
  if (mediaPreview.url) {
    URL.revokeObjectURL(mediaPreview.url);
  }
  setMediaPreview({ file: null, url: null, type: null, name: null });
};

const uploadFileToCloudinary = async (file, type) => {
  let preset;
  switch (type) {
    case 'image': preset = 'hello-melo-preset'; break;
    case 'video': preset = 'hello-melo-video-preset'; break;
    case 'document': preset = 'hello-melo-document-preset'; break;
    default: throw new Error('Unsupported media type.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', preset);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const url = `https://api.cloudinary.com/v1_1/dibmd19st/${type === 'document' ? 'raw' : type}/upload`;
    xhr.open('POST', url, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setUploadProgress(Math.round((event.loaded * 100) / event.total));
      }
    };
    xhr.onload = () => {
      if (xhr.status === 200) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        reject(new Error(`Upload failed: ${xhr.statusText}`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.send(formData);
  });
};

const handleSendMedia = async () => {
  if (!mediaPreview.file) return;

  setIsModerating(true); // Start loading state
  try {
    // First, check the caption for inappropriate content
    const caption = newMessage.trim();
    if (caption) {
      const isHarmful = await moderateContent(caption);
      if (isHarmful) {
        alert("Your caption contains inappropriate content and was not sent.");
        setIsModerating(false);
        return; // Block the message
      }
    }

    // If content is clean, proceed with the upload and send
    setUploadingMedia(1);
    const cloudinaryResponse = await uploadFileToCloudinary(mediaPreview.file, mediaPreview.type);
    const mediaUrl = cloudinaryResponse.secure_url;

    const messageData = {
      senderId: currentUser.id, timestamp: serverTimestamp(), seenBy: [currentUser.id],
      text: caption, mediaType: mediaPreview.type,
      imageUrl: mediaPreview.type === 'image' ? mediaUrl : "",
      videoUrl: mediaPreview.type === 'video' ? mediaUrl : "",
      documentUrl: mediaPreview.type === 'document' ? mediaUrl : "",
      fileName: mediaPreview.type === 'document' ? mediaPreview.name : "",
    };

    await addDoc(collection(db, "groups", group.id, "messages"), messageData);

  } catch (err) {
    console.error("Failed to send media:", err);
    alert("Failed to send media. Please try again.");
  } finally {
    setIsModerating(false); // Stop loading state
    handleCancelMedia();
    setNewMessage("");
    setUploadingMedia(0);
    setUploadProgress(0);
  }
};



  const handleDeleteMessage = async (messageId) => {
    if (!group) return;
    const confirmed = window.confirm(
      "Are you sure you want to delete this message?"
    );
    if (!confirmed) return;
    try {
      const messageDocRef = doc(db, "groups", group.id, "messages", messageId);
      await deleteDoc(messageDocRef);
      console.log("Message deleted successfully.");
    } catch (error) {
      console.error("Error deleting message:", error);
      alert("Failed to delete message. Please try again.");
    }
  };


  const handleDeleteGroup = async () => {
    if (!group) return;
    const confirmed = window.confirm(
      "Are you the last member, or do you want to delete the group and all its data (including messages)? This cannot be undone."
    );
    if (!confirmed) return;
    try {
      const groupDocRef = doc(db, "groups", group.id);
      await deleteDoc(groupDocRef);
      const members = group.members || [];
      for (const memberId of members) {
        const userGroupDocRef = doc(db, "userGroups", memberId);
        const userGroupSnap = await getDoc(userGroupDocRef);
        if (userGroupSnap.exists()) {
          await updateDoc(userGroupDocRef, {
            groupIds: arrayRemove(group.id),
          });
        }
      }
      setGroup(null);
      setMessages([]);
      setJoinedGroups((prev) => prev.filter((id) => id !== group.id));
      setAllGroupsData((prev) => {
        const newAllGroupsData = { ...prev };
        delete newAllGroupsData[group.id];
        return newAllGroupsData;
      });
      console.log(`Group "${group.name}" has been deleted.`);
      setDisplayingHomeView(true);
    } catch (error) {
      console.error("Error deleting group:", error);
      alert("Failed to delete group. Please try again.");
    }
  };


  const handleEmojiClick = (emojiObject) => {
    setNewMessage((prevMessage) => prevMessage + emojiObject.emoji);
    setShowEmoji(false);
  };


  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };


  // Poll functions
  const createPoll = async () => {
    if (!group) {
      console.error("No group selected to create poll in.");
      return;
    }
    if (!pollQuestion.trim()) {
      alert("Please enter a poll question.");
      return;
    }
    const filteredOptions = pollOptions.filter((opt) => opt.trim());
    if (filteredOptions.length < 2) {
      alert("Please enter at least two valid options.");
      return;
    }
    const pollData = {
      isPoll: true,
      senderId: currentUser.id,
      timestamp: serverTimestamp(),
      seenBy: [currentUser.id],
      pollQuestion: pollQuestion.trim(),
      pollOptions: filteredOptions.map(opt => ({
        text: opt.trim(),
        votes: 0,
      })),
      pollVotes: {},
    };
    try {
      const messagesRef = collection(db, "groups", group.id, "messages");
      await addDoc(messagesRef, pollData);
      console.log("Poll created successfully!");
      setPollQuestion("");
      setPollOptions(["", ""]);
      setShowPollModal(false);
    } catch (err) {
      console.error("Error creating poll:", err);
      alert("Failed to create poll. Please try again.");
    }
  };


  const handleVote = async (messageId, optionIndex) => {
    if (!group || !currentUser?.id) return;
    const messageDocRef = doc(db, "groups", group.id, "messages", messageId);
    const messageSnap = await getDoc(messageDocRef);
    if (!messageSnap.exists()) {
      console.error("Poll message not found.");
      return;
    }
    const pollData = messageSnap.data();
    const currentVoteIndex = pollData.pollVotes ? pollData.pollVotes[currentUser.id] : undefined;
    if (currentVoteIndex !== undefined && currentVoteIndex === optionIndex) {
      console.log("User is trying to vote for the same option. No change needed.");
      return;
    }
    try {
      const newOptions = [...pollData.pollOptions];
      const newPollVotes = { ...pollData.pollVotes };
      if (currentVoteIndex !== undefined) {
        newOptions[currentVoteIndex].votes = Math.max(0, (newOptions[currentVoteIndex].votes || 0) - 1);
      }
      newOptions[optionIndex].votes = (newOptions[optionIndex].votes || 0) + 1;
      newPollVotes[currentUser.id] = optionIndex;
      await updateDoc(messageDocRef, {
        pollOptions: newOptions,
        pollVotes: newPollVotes,
      });
      console.log("Vote recorded successfully!");
    } catch (error) {
      console.error("Error recording vote:", error);
      alert("Failed to record vote. Please try again.");
    }
  };


  const handleShowVoters = (messageId, optionIndex) => {
    const pollMessage = messages.find(msg => msg.id === messageId);
    if (!pollMessage || !pollMessage.pollVotes) return;
    
    const voters = Object.keys(pollMessage.pollVotes)
      .filter(voterId => pollMessage.pollVotes[voterId] === optionIndex)
      .map(voterId => membersInfo[voterId]?.username || 'Unknown User');
      
    setSelectedPollVoters(voters);
    setShowVotersModal(true);
  };


  // Quiz functions
  const handleQuizOptionChange = (index, e) => {
    const newOptions = [...quizOptions];
    newOptions[index] = e.target.value;
    setQuizOptions(newOptions);
  };

  const handleAddQuizOption = () => {
    if (quizOptions.length < 5) {
      setQuizOptions(prev => [...prev, ""]);
    }
  };
  
  const handleRemoveQuizOption = (indexToRemove) => {
      const newOptions = quizOptions.filter((_, index) => index !== indexToRemove);
      setQuizOptions(newOptions);
      if (correctAnswerIndex === indexToRemove) {
          setCorrectAnswerIndex(null);
      } else if (correctAnswerIndex > indexToRemove) {
          setCorrectAnswerIndex(prev => prev - 1);
      }
  };


  const createQuiz = async () => {
    if (!group) {
        alert("Please select a group first.");
        return;
    }
    if (!quizQuestion.trim() || quizOptions.filter(opt => opt.trim()).length < 2 || correctAnswerIndex === null) {
        alert("Please fill in the question, at least two options, and select the correct answer.");
        return;
    }
    const quizData = {
        isQuiz: true,
        senderId: currentUser.id,
        timestamp: serverTimestamp(),
        quizQuestion: quizQuestion.trim(),
        quizOptions: quizOptions.filter(opt => opt.trim()),
        correctAnswerIndex: correctAnswerIndex,
        userAnswers: {},
    };
    try {
        const messagesRef = collection(db, "groups", group.id, "messages");
        await addDoc(messagesRef, quizData);
        console.log("Quiz created successfully!");
        setQuizQuestion("");
        setQuizOptions(["", ""]);
        setCorrectAnswerIndex(null);
        setShowQuizModal(false);
    } catch (err) {
        console.error("Error creating quiz:", err);
        alert("Failed to create quiz. Please try again.");
    }
  };


  const handleQuizAnswer = async (messageId, optionIndex) => {
    if (!group || !currentUser?.id) return;
    const alreadyAnswered = answeredQuizzes[messageId];
    if (alreadyAnswered) {
        console.log("Quiz already answered by this user.");
        return;
    }
    const messageDocRef = doc(db, "groups", group.id, "messages", messageId);
    const messageSnap = await getDoc(messageDocRef);
    if (!messageSnap.exists()) return;
    const quizData = messageSnap.data();
    const isCorrect = optionIndex === quizData.correctAnswerIndex;
    
    setAnsweredQuizzes(prev => ({ ...prev, [messageId]: true }));
    setQuizAnswerStatus(prev => ({ ...prev, [messageId]: isCorrect }));

    if (isCorrect) {
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 5000);
    }

    try {
        const newAnswers = { ...(quizData.userAnswers || {}) };
        if (!newAnswers[currentUser.id]) {
            newAnswers[currentUser.id] = optionIndex;
            await updateDoc(messageDocRef, { userAnswers: newAnswers });
        }
    } catch (error) {
        console.error("Error updating quiz answers:", error);
    }
  };


  useEffect(() => {
    if (group && currentUser?.id) {
      const unSub = onSnapshot(
        query(
          collection(db, "groups", group.id, "messages"),
          orderBy("timestamp", "asc")
        ),
        (snapshot) => {
          const fetchedMessages = snapshot.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
          }));
          const updatedMessages = fetchedMessages.map((msg) => {
            if (msg.senderId !== currentUser.id && msg.seenBy && !msg.seenBy.includes(currentUser.id)) {
              updateDoc(doc(db, "groups", group.id, "messages", msg.id), {
                seenBy: arrayUnion(currentUser.id),
              });
            }
            return msg;
          });
          setMessages(updatedMessages);
          if (messagesEndRef.current) {
            scrollToBottom();
          }
        }
      );
      return () => unSub();
    }
  }, [group, currentUser]);


  useEffect(() => {
    const fetchJoinedGroups = async () => {
      if (!currentUser?.id) return;
      const userGroupDocRef = doc(db, "userGroups", currentUser.id);
      const userGroupSnap = await getDoc(userGroupDocRef);
      if (userGroupSnap.exists()) {
        const groupIds = userGroupSnap.data().groupIds || [];
        setJoinedGroups(groupIds);
        const groupDataMap = {};
        for (const id of groupIds) {
          const groupDocRef = doc(db, "groups", id);
          const groupSnap = await getDoc(groupDocRef);
          if (groupSnap.exists()) {
            const groupData = groupSnap.data();
            groupDataMap[id] = {
              name: groupData.name,
              shortId: groupData.shortId
            };
          }
        }
        setAllGroupsData(groupDataMap);
        setDisplayingHomeView(true);
      } else {
        setJoinedGroups([]);
        setAllGroupsData({});
        setDisplayingHomeView(true);
      }
    };
    fetchJoinedGroups();
  }, [currentUser]);

  useEffect(() => {
    // This effect runs if the URL has a group ID in it
    if (urlGroupId && joinedGroups.includes(urlGroupId)) {
        // Check if the group from the URL is not already the one being displayed
        if (group?.id !== urlGroupId) {
            selectGroup(urlGroupId);
        }
    }
}, [urlGroupId, joinedGroups, group]);

  useEffect(() => {
    const fetchMembersInfo = async () => {
      if (!group || !group.members) return;
      const membersData = {};
      const uniqueMemberIds = Array.from(new Set(group.members));
      for (const memberId of uniqueMemberIds) {
        const userDocRef = doc(db, "users", memberId);
        const userSnap = await getDoc(userDocRef);
        if (userSnap.exists()) {
          membersData[memberId] = userSnap.data();
        }
      }
      setMembersInfo(membersData);
    };
    fetchMembersInfo();
    if (group && currentUser?.id) {
      setIsAdmin(group.admin === currentUser.id);
      setIsCoAdmin(group.coAdmins?.includes(currentUser.id) || false);
    }
  }, [group, currentUser]);


  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowScrollBtn(!entry.isIntersecting);
      },
      {
        root: null,
        rootMargin: "0px",
        threshold: 0,
      }
    );
    const currentRef = messagesEndRef.current;
    if (currentRef) {
      observer.observe(currentRef);
    }
    return () => {
      if (currentRef) {
        observer.unobserve(currentRef);
      }
    };
  }, [messages]);


  const handleLeaveGroup = async () => {
    if (!group || !currentUser?.id) return;
    const confirmed = window.confirm(
      `Are you sure you want to leave the group: "${group.name}"?`
    );
    if (!confirmed) return;
    try {
      await updateDoc(doc(db, "groups", group.id), {
        members: arrayRemove(currentUser.id),
        coAdmins: arrayRemove(currentUser.id),
      });
      if (group.admin === currentUser.id) {
        const remainingMembers = group.members.filter(memberId => memberId !== currentUser.id);
        let newAdminId = null;
        if (group.coAdmins && group.coAdmins.length > 0) {
          const remainingCoAdmins = group.coAdmins.filter(coAdminId => coAdminId !== currentUser.id);
          if (remainingCoAdmins.length > 0) {
            newAdminId = remainingCoAdmins[0];
          }
        }
        if (!newAdminId && remainingMembers.length > 0) {
          newAdminId = remainingMembers[0];
        }
        if (newAdminId) {
          await updateDoc(doc(db, "groups", group.id), {
            admin: newAdminId,
            coAdmins: arrayRemove(newAdminId)
          });
          console.log(`You have left the group. Admin ownership transferred to ${membersInfo[newAdminId]?.username || 'a new member'}.`);
        } else {
          const confirmedDelete = window.confirm("You are the last member of this group. Do you want to delete the group entirely?");
          if (confirmedDelete) {
            await handleDeleteGroup();
            return;
          }
        }
      }
      const userGroupDocRef = doc(db, "userGroups", currentUser.id);
      const userGroupSnap = await getDoc(userGroupDocRef);
      if (userGroupSnap.exists()) {
        await updateDoc(userGroupDocRef, {
          groupIds: arrayRemove(group.id),
        });
      }
      setAllGroupsData((prev) => {
        const newAllGroupsData = { ...prev };
        delete newAllGroupsData[group.id];
        return newAllGroupsData;
      });
      console.log(`You have left the group: ${group.name}`);
      setGroup(null);
      setMessages([]);
      setJoinedGroups((prev) => prev.filter((id) => id !== group.id));
      setDisplayingHomeView(true);
    } catch (error) {
      console.error("Error leaving group:", error);
      console.error("Failed to leave group. Please try again.");
    }
  };


  const handleRemoveUser = async (userToRemove) => {
    if (!group || !(isAdmin || isCoAdmin)) {
      console.error("You are not authorized to remove users from this group.");
      return;
    }
    if (!userToRemove || !userToRemove.id) {
      console.error("No user selected for removal.");
      return;
    }
    const userIdToRemove = userToRemove.id;
    if (userIdToRemove === currentUser.id) {
      console.error("You cannot remove yourself.");
      return;
    }
    if (userIdToRemove === group.admin && isCoAdmin && !isAdmin) {
      console.error("Co-Admins cannot remove the group's main Admin.");
      return;
    }
    if (!group.members.includes(userIdToRemove)) {
      console.error("User not found in this group's members list.");
      return;
    }
    const confirmed = window.confirm(
      `Are you sure you want to remove ${userToRemove.username} from the group?`
    );
    if (!confirmed) {
      return;
    }
    try {
      await updateDoc(doc(db, "groups", group.id), {
        members: arrayRemove(userIdToRemove),
        coAdmins: arrayRemove(userIdToRemove),
      });
      const userGroupDocRef = doc(db, "userGroups", userIdToRemove);
      const userGroupSnap = await getDoc(userGroupDocRef);
      if (userGroupSnap.exists()) {
        await updateDoc(userGroupDocRef, {
          groupIds: arrayRemove(group.id),
        });
      }
      console.log(`User ${userToRemove.username} has been removed from the group.`);
      const updatedGroupSnap = await getDoc(doc(db, "groups", group.id));
      if (updatedGroupSnap.exists()) {
        setGroup({ id: group.id, ...updatedGroupSnap.data() });
      } else {
        setGroup(null);
        setMessages([]);
        setJoinedGroups((prev) => prev.filter((id) => id !== group.id));
        setDisplayingHomeView(true);
      }
      setSelectedUserForRemoval(null);
      setShowRemoveUserModal(false);
    } catch (error) {
      console.error("Error removing user:", error);
      console.error("Failed to remove user. Please try again.");
    }
  };


  const handleCloseRemoveUserModal = () => {
    setSelectedUserForRemoval(null);
    setShowRemoveUserModal(false);
  };


  const handleGroupUpdateFromAdminPanel = (updatedGroupData) => {
    if (updatedGroupData === null) {
      setGroup(null);
      setMessages([]);
      setJoinedGroups((prev) => prev.filter((id) => id !== group.id));
      setDisplayingHomeView(true);
    } else {
      setGroup(updatedGroupData);
      setAllGroupsData((prev) => ({
        ...prev,
        [updatedGroupData.id]: {
          name: updatedGroupData.name || `Group ${updatedGroupData.id}`,
          shortId: updatedGroupData.shortId
        },
      }));
    }
  };


  const getAllFiles = () => {
    return messages.filter(
      (msg) => msg.imageUrl || msg.videoUrl || msg.documentUrl
    );
  };


  const getSortedMembers = () => {
    if (!group || !membersInfo) return [];
    const membersArray = Object.values(membersInfo);
    return membersArray.sort((a, b) => {
      if (a.id === group.admin && b.id !== group.admin) return -1;
      if (b.id === group.admin && a.id !== group.admin) return 1;
      const aIsCoAdmin = group.coAdmins && group.coAdmins.includes(a.id);
      const bIsCoAdmin = group.coAdmins && group.coAdmins.includes(b.id);
      if (aIsCoAdmin && !bIsCoAdmin) return -1;
      if (bIsCoAdmin && !aIsCoAdmin) return 1;
      if (a.id === currentUser?.id && b.id !== currentUser?.id) return -1;
      if (b.id === currentUser?.id && a.id !== currentUser?.id) return 1;
      return a.username.localeCompare(b.username);
    });
  };


  const handleRedirectToPersonalChat = async (clickedMember) => {
    if (!currentUser || !clickedMember || currentUser.id === clickedMember.id) {
      console.log("Cannot redirect to personal chat: invalid user or clicking self.");
      return;
    }
    setShowMembersDropdown(false);
    const userId = currentUser.id;
    const receiverId = clickedMember.id;
    try {
      const userChatsRef = doc(db, "userchats", userId);
      const userChatsSnap = await getDoc(userChatsRef);
      let personalChatId = null;
      if (userChatsSnap.exists()) {
        const chats = userChatsSnap.data().chats || [];
        for (const chat of chats) {
          if (chat.receiverId === receiverId) {
            personalChatId = chat.chatId;
            break;
          }
        }
      }
      if (!personalChatId) {
        const newChatDocRef = await addDoc(collection(db, "chats"), {
          createdAt: serverTimestamp(),
          messages: [],
        });
        personalChatId = newChatDocRef.id;
        await updateDoc(userChatsRef, {
          chats: arrayUnion({
            chatId: personalChatId,
            receiverId: receiverId,
            updatedAt: Date.now(),
            isSeen: true,
          }),
        });
        const receiverUserChatsRef = doc(db, "userchats", receiverId);
        const receiverUserChatsSnap = await getDoc(receiverUserChatsRef);
        if (receiverUserChatsSnap.exists()) {
          await updateDoc(receiverUserChatsRef, {
            chats: arrayUnion({
              chatId: personalChatId,
              receiverId: userId,
              updatedAt: Date.now(),
              isSeen: false,
            }),
          });
        } else {
          await setDoc(receiverUserChatsRef, {
            chats: [{
              chatId: personalChatId,
              receiverId: userId,
              updatedAt: Date.now(),
              isSeen: false,
            }],
          });
        }
      }
      changeChat(personalChatId, clickedMember);
      navigate("/chat");
    } catch (err) {
      console.error("Error redirecting to personal chat:", err);
      setError("Failed to open personal chat. Please try again.");
    }
  };


  const openMediaModal = (url, type, name = "") => {
    setSelectedMedia({ url, type, name });
    setShowMediaModal(true);
  };


  const closeMediaModal = () => {
    setSelectedMedia(null);
    setShowMediaModal(false);
  };


  const handleDownload = async () => {
    if (!selectedMedia?.url) {
      console.warn("No media selected or media URL is missing for download.");
      return;
    }
    try {
      const response = await fetch(selectedMedia.url);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const blob = await response.blob();
      let fileExtension = 'bin';
      if (selectedMedia.type === 'image') {
        fileExtension = blob.type.split('/')[1] || 'png';
      } else if (selectedMedia.type === 'video') {
        fileExtension = blob.type.split('/')[1] || 'mp4';
      } else if (selectedMedia.type === 'document') {
        const originalExtension = selectedMedia.name ? selectedMedia.name.split('.').pop() : 'pdf';
        fileExtension = originalExtension;
      }
      const filename = selectedMedia.name || `download_${Date.now()}.${fileExtension}`;
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      console.log('Download initiated successfully!');
    } catch (error) {
      console.error("Error downloading file:", error);
      setError("Failed to download file.");
    }
  };

  const handleKeyDown = (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
};


  const handleShare = async () => {
    if (!selectedMedia?.url) {
      console.warn("No media selected or media URL is missing for sharing.");
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({
          title: selectedMedia.name || `Shared ${selectedMedia.type}`,
          url: selectedMedia.url,
        });
        console.log('Media shared successfully!');
      } catch (error) {
        if (error.name === "AbortError") {
          console.log('Media sharing cancelled by user.');
        } else {
          console.error('Error sharing media:', error);
          setError("Failed to share media. Please try again.");
        }
      }
    } else {
      console.log("Web Share API is not supported in your browser. You can manually copy the link:", selectedMedia.url);
    }
  };

  const handleGenerateInviteLink = () => {
    if (!group?.shortId) return;
    // This creates a full URL like: https://your-website.com/join-group/AbC123
    const link = `${window.location.origin}/join-group/${group.shortId}`;
    setInviteLink(link);
    setShowInviteModal(true);
  };

  const copyInviteLink = () => {
    navigator.clipboard.writeText(inviteLink).then(() => {
        alert("Link copied to clipboard!");
        setShowInviteModal(false);
    }).catch(err => {
      console.error('Failed to copy link: ', err);
        alert("Failed to copy link.");
    });
  };


  if (isUserLoading) {
    return (
      <div className="loading-screen">
        <div className="spinner">
          <div></div><div></div><div></div><div></div>
        </div>
        <span>Loading user data...</span>
      </div>
    );
  }


  if (!currentUser) {
    return (
      <div className="container-v2">
        <div className="main-wrapper-v2">
          <h2 className="group-title-v2">Melo Group Chat</h2>
          <p className="error-v2">Please log in to access group chats.</p>
          <button onClick={() => navigate("/")} className="btn-v2 home-btn-bottom">
            Go to Home/Login
          </button>
        </div>
      </div>
    );
  }


  return (
    <div className="container-v2">
      <div className="main-wrapper-v2">
        <h2 className="group-title-v2">Melo Group Chat</h2>


        {joinedGroups.length > 0 && (
          <div className="group-select-dropdown-wrapper">
            <label htmlFor="group-select" className="sr-only">Select Group</label>
            <select
              id="group-select"
              className="group-select-dropdown"
              onChange={(e) => handleSelectGroup(e.target.value)}
              value={group?.id || ''}
            >
              <option value="">{group ? `Currently: ${group.name} (ID: ${group.shortId})` : 'Select a Group'}</option>
              {joinedGroups.map((groupId) => (
                <option key={groupId} value={groupId}>
                  {allGroupsData[groupId]?.name || `Group ${groupId}`} (ID: {allGroupsData[groupId]?.shortId || 'N/A'})
                </option>
              ))}
              {group && <option value="">--- Create/Join New Group ---</option>}
            </select>
          </div>

          
        )}

        {showConfetti && <Confetti />}


        {displayingHomeView ? (
          <>
            <div className="group-create-v2">
              <h3>Create a New Group</h3>
              <input
                value={groupNameInput}
                onChange={(e) => setGroupNameInput(e.target.value)}
                placeholder="Group Name"
                className="input-v2"
              />
              <div className="custom-select-wrapper">
  <div className="custom-select-selected" onClick={() => setIsCategoryOpen(prev => !prev)}>
    <span>
      {/* Find the name of the selected category to display it */}
      {categories.find(c => c.id === newGroupCategory)?.name || "Select Category"}
    </span>
    <div className={`arrow ${isCategoryOpen ? 'open' : ''}`}></div>
  </div>

  {isCategoryOpen && (
    <div className="custom-select-options">
      {categories.map(cat => (
        <div
          key={cat.id}
          className="custom-select-option"
          onClick={() => {
            setNewGroupCategory(cat.id);
            setIsCategoryOpen(false);
          }}
        >
          {cat.name}
        </div>
      ))}
    </div>
  )}
</div>
              <button onClick={createGroup} className="btn-v2">
                Create
              </button>
            </div>

            <div className="group-join-v2">
              <h3>Join with Group ID</h3>
              <input
                value={groupIdInput}
                onChange={(e) => setGroupIdInput(e.target.value)}
                placeholder="Enter Melo Group ID"
                className="input-v2"
              />
              <button onClick={joinGroup} className="btn-v2">
                Join
              </button>
            </div>

            <div className="discover-section">
              <h3>Discover Groups by Category</h3>
              <div className="category-buttons">
                {categories.map(cat => (
                  <button
                    key={cat.id}
                    className={`btn-v2 category-btn ${selectedCategory === cat.id ? 'active' : ''}`}
                    onClick={() => handleDiscoverCategory(cat.id)}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {isLoadingDiscover && <p>Loading groups...</p>}

              <div className="discover-groups-list">
                {discoverGroups.map(group => (
                  <div key={group.id} className="discover-group-item">
                    <span>{group.name} ({group.members.length} members)</span>
                    <button
                      className="btn-v2 join-discover-btn"
                      onClick={async () => {
                        if (group.members.includes(currentUser.id)) {
                          alert("You are already a member. Selecting group.");
                          await selectGroup(group.id);
                        } else {
                          setGroupIdInput(group.shortId);
                          setTimeout(() => joinGroup(), 0);
                        }
                      }}
                    >
                      {group.members.includes(currentUser.id) ? 'View' : 'Join'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {error && <p className="error-v2">{error}</p>}
            <button onClick={() => navigate("/")} className="btn-v2 home-btn-bottom">
              Go To Melo
            </button>
          </>
        ) : (
          <>
            <div className="group-header-v2">
              <div className="group-name-info-v2">
                {" "}
                {group && (
                  <>
                    Group: {group.name} (ID: {group.shortId})
                    {group.tagline && <p className="group-tagline-v2">"{group.tagline}"</p>}
                  </>
                )}
              </div>
              <button onClick={handleGenerateInviteLink} className="btn-v2 invite-btn" title="Create Invite Link">
            🔗 Invite
        </button>
              <div className="members-dropdown-toggle-wrapper">
                  {!displayingHomeView && (
            <button className="floating-ai-button" onClick={handleAiButtonClick} title="Ask Melo AI">
              <img src="./melo-ai.png" alt="Ask Melo AI"/>
            </button>
          )}
                <button
                  className="members-dropdown-toggle-btn"
                  onClick={() => setShowMembersDropdown((prev) => !prev)}
                  title="Toggle Members List"
                >
                  {showMembersDropdown ? "▲" : "▼"}{" "}
                </button>
                {showMembersDropdown && (
                  <div className="members-dropdown-content">
                    <h4 className="members-list-title">Group Members</h4>
                    <ul className="members-list-ul">
                      {getSortedMembers().map((member) => (
                        <li
                          key={member.id}
                          className="member-list-item"
                          onClick={() => handleRedirectToPersonalChat(member)}
                        >
                          <img
                            src={member.avatar || "./avatar.png"}
                            alt={member.username}
                            className="member-avatar-list"
                          />
                          <span className="member-username-list">
                            {member.username}
                            {member.id === currentUser.id && " (You)"}
                            {member.id === group?.admin && " (Admin)"}
                            {group.coAdmins?.includes(member.id) && member.id !== group.admin && " (Co-Admin)"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>


            {showFilesSection ? (
              <div className="files-section-v2">
                <h3>All Files in this Group</h3>
                <div className="files-grid-v2">
                  {getAllFiles().length > 0 ? (
                    getAllFiles().map((fileMsg) => (
                      <div key={fileMsg.id} className="file-item-v2">
                        {fileMsg.imageUrl ? (
                          <a
                            href={fileMsg.imageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <img
                              src={fileMsg.imageUrl}
                              className="file-thumb-v2"
                              alt="File"
                            />
                            <p className="file-name-v2">Image</p>
                          </a>
                        ) : fileMsg.videoUrl ? (
                          <a
                            href={fileMsg.videoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <video
                              src={fileMsg.videoUrl}
                              className="file-thumb-v2"
                              preload="metadata"
                            />
                            <p className="file-name-v2">Video</p>
                          </a>
                        ) : fileMsg.documentUrl ? (
                          <a
                            href={fileMsg.documentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="document-item-link-v2"
                          >
                            <img
                              src="./document.png"
                              alt="Document"
                              className="file-icon-v2"
                            />
                            <p className="file-name-v2">
                              {fileMsg.fileName || "Document"}
                            </p>
                          </a>
                        ) : null}
                        <span className="file-sender-date-v2">
                          {membersInfo[fileMsg.senderId]?.username || "Unknown"}
                          ,{" "}
                          {fileMsg.timestamp?.toDate?.().toLocaleDateString() ||
                            "N/A"}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p>No files sent in this group yet.</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="messages-container-v2">
                {messages.map((msg) => {
                  const isSender = msg.senderId === currentUser.id;
                  let userInfo, avatar, username;
                const isAiMessage = msg.senderId === 'melo-ai-assistant';

                if (isAiMessage) {
                avatar = "./melo-ai.png"; // Create a special avatar for the bot in your /public folder
                username = "Melo AI";
                } else {
                  userInfo = membersInfo[msg.senderId] || {};
                  avatar = userInfo.avatar || "./avatar.png";
                  username = userInfo.username || "User";
                }
                  const timestamp =
                    msg.timestamp?.toDate?.().toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    }) || "";
                  return (
                    <div
                      key={msg.id}
                      className={`message-v2 ${ isAiMessage ? 'ai-message' : (isSender ? "sent-v2" : "received-v2") } ${ msg.selfDestruct ? 'self-destruct' : '' }`}
                    >
                      <div className="avatar-wrapper-v2">
                        <img className="avatar-v2" src={avatar} alt="avatar" />
                      </div>
                      <div className="message-content-v2">
                        <div className="meta-v2">
                          <span className="username-v2">{username}</span>
                          <span className="timestamp-v2">{timestamp}</span>
                          {(isAdmin || isCoAdmin) && (
                            <button
                              onClick={() => handleDeleteMessage(msg.id)}
                              className="delete-message-btn"
                              title="Delete Message"
                            >
                              🗑️
                            </button>
                          )}
                        </div>
                        {msg.isPoll ? (
                          <div className="poll-container-v2">
                            <h4 className="poll-question-v2">{msg.pollQuestion}</h4>
                            <div className="poll-options-v2">
                              {msg.pollOptions.map((option, index) => {
                                const totalVotes = msg.pollOptions.reduce(
                                  (sum, opt) => sum + opt.votes,
                                  0
                                );
                                const percentage = totalVotes > 0 ? (option.votes / totalVotes) * 100 : 0;
                                const hasVoted = msg.pollVotes && msg.pollVotes[currentUser.id] !== undefined;
                                const userVotedForThisOption = msg.pollVotes && msg.pollVotes[currentUser.id] === index;
                                return (
                                  <div key={index} className="poll-option-v2">
                                    <div className="option-text-v2">
                                      {option.text}
                                      {hasVoted && (
                                        <span 
                                          className="vote-count-v2"
                                          onClick={() => handleShowVoters(msg.id, index)}
                                        >
                                          ({option.votes} votes)
                                        </span>
                                      )}
                                    </div>
                                    <div className="poll-bar-v2" style={{ width: `${percentage}%` }}></div>
                                    {!hasVoted && (
                                      <button className="vote-btn-v2" onClick={() => handleVote(msg.id, index)}>Vote</button>
                                    )}
                                    {hasVoted && (
                                      <button className="vote-btn-v2" onClick={() => handleVote(msg.id, index)}>Change Vote</button>
                                    )}
                                    {userVotedForThisOption && <span className="your-vote-v2">✔️</span>}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : msg.isQuiz ? (
                          <div className="quiz-container-v2">
                            <h4 className="quiz-question-v2">{msg.quizQuestion}</h4>
                            <div className="quiz-options-v2">
                                {msg.quizOptions.map((option, index) => {
                                    const hasAnswered = msg.userAnswers?.[currentUser.id] !== undefined;
                                    const isCorrectAnswer = hasAnswered && index === msg.correctAnswerIndex;
                                    const isUserAnswer = msg.userAnswers?.[currentUser.id] === index;

                                    return (
                                        <div 
                                          key={index}
                                          className={`quiz-option-v2 ${hasAnswered ? 'disabled' : ''} ${isUserAnswer ? (isCorrectAnswer ? 'user-correct' : 'user-wrong') : ''}`}
                                          onClick={() => !hasAnswered && handleQuizAnswer(msg.id, index)}
                                        >
                                            <span className="quiz-option-text-v2">{option}</span>
                                            {isCorrectAnswer && <span className="correct-answer-indicator-v2">✔️</span>}
{hasAnswered && isUserAnswer && !isCorrectAnswer && <span className="wrong-answer-indicator-v2">❌</span>}
{hasAnswered && index === msg.correctAnswerIndex && !isUserAnswer && <span className="correct-answer-indicator-v2">🏆</span>}

                                        </div>
                                    );
                                })}
                            </div>
                            {hasAnswered && (
                                <p className="quiz-answer-status">
                                    {quizAnswerStatus[msg.id] === true
                                        ? "Correct! 🎉"
                                        : `Wrong! The correct answer was: ${msg.quizOptions[msg.correctAnswerIndex]}`}
                                </p>
                            )}
                          </div>
                        ) : msg.imageUrl ? (
                          <div
                            onClick={() => openMediaModal(msg.imageUrl, "image")}
                            className="clickable-media-wrapper"
                          >
                            <img
                              src={msg.imageUrl}
                              className="chat-image-v2"
                              alt="Sent media"
                            />
                          </div>
                        ) : msg.videoUrl ? (
                          <div
                            onClick={() => openMediaModal(msg.videoUrl, "video")}
                            className="clickable-media-wrapper"
                          >
                            <video
                              src={msg.videoUrl}
                              className="chat-video-v2"
                              controls
                              preload="metadata"
                            >
                              Your browser does not support the video tag.
                            </video>
                          </div>
                        ) : msg.documentUrl ? (
                          <a
                            href={msg.documentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="chat-document-link-v2"
                          >
                            <img
                              src="./document.png"
                              alt="Document Icon"
                              className="document-icon-v2"
                            />
                            <p className="document-name-v2">
                              {msg.fileName || "Document"}
                            </p>
                          </a>
                        ) : (
                          <div className="bubble-v2">{msg.text}</div>
                        )}
                        {translatedMessages[msg.id] && (
    <div className="translation-result">
      {translatedMessages[msg.id]}
    </div>
  )}
  {msg.text && !isAiMessage && isTranslating !== msg.id && (
    <button onClick={() => handleTranslate(msg.id, msg.text)} className="translate-btn">
        {translatedMessages[msg.id] ? "Show Original" : "Translate"}
    </button>
  )}
  {isTranslating === msg.id && <span className="translating-status">Translating...</span>}
                        
                        {isSender && (
                      <div className="status-v2">
                      {group?.members?.length === msg.seenBy?.length ? "Seen" : "Delivered"}
                      </div>
                        )}
                      </div>
                      
                    </div>
                  );
                })}
                {isAiThinking && (
                  <div className="message-v2 ai-message">
                    <div className="avatar-wrapper-v2">
                      <img className="avatar-v2" src="./melo-ai.png" alt="Melo AI" />
                    </div>
                    <div className="message-content-v2">
                      <div className="meta-v2">
                        <span className="username-v2">Melo AI</span>
                        <span className="timestamp-v2">{new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                      <div className="bubble-v2 typing-indicator">
                        <span>Melo AI is thinking...</span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}


            {!showFilesSection && showScrollBtn && (
              <button onClick={scrollToBottom} className="scroll-btn-v2">
                ↓ Scroll to Bottom
              </button>
            )}

            {summary && (
  <div className="modal-overlay" onClick={() => setSummary(null)}>
    <div className="modal-content" onClick={(e) => e.stopPropagation()}>
      <button className="modal-close-btn" onClick={() => setSummary(null)}>X</button>
      <h3>Conversation Summary</h3>
      <div className="summary-text">
        {isSummarizing ? (
          <p>{summary}</p> // Shows "Generating summary..."
        ) : (
          // This will format the summary with bullet points
          summary.split('\n').map((line, index) => {
            if (line.startsWith('* ')) {
              return <p key={index} className="summary-bullet">• {line.substring(2).trim()}</p>;
            } else if (line.trim()) {
              return <p key={index}>{line.trim()}</p>;
            }
            return null;
          })
        )}
      </div>
    </div>
  </div>
)}


            {!showFilesSection && (
<div className="bottom-bar-v2">
  {/* If a media item is being previewed, show this special UI */}
  {mediaPreview.url ? (
    <div className="media-preview-container">
      <div className="media-preview-item">
        {mediaPreview.type === 'image' && <img src={mediaPreview.url} alt="Preview" />}
        {mediaPreview.type === 'video' && <video src={mediaPreview.url} controls />}
        {mediaPreview.type === 'document' && (
          <div className="document-preview">
            <img src="./document.png" alt="doc" />
            <span>{mediaPreview.name}</span>
          </div>
        )}
      </div>
      <input
        type="text"
        className="caption-input"
        placeholder="Add a caption..."
        value={newMessage}
        onChange={(e) => setNewMessage(e.target.value)}
        disabled={uploadingMedia === 1 || isModerating}
      />
      <div className="media-preview-actions">
        <button onClick={handleSendMedia} className="send-media-btn" disabled={uploadingMedia === 1 || isModerating}>
  {isModerating ? 'Checking...' : (uploadingMedia === 1 ? `Sending... ${uploadProgress}%` : 'Send')}
</button>
        <button onClick={handleCancelMedia} className="cancel-media-btn" disabled={uploadingMedia === 1}>
          Cancel
        </button>
      </div>
    </div>
  ) : (
    /* Otherwise, show the normal message bar */
    <>
      <label className="upload-label-v2" title="Upload Image">
        🖼️
        <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => handleMedia(e, 'image')} />
      </label>
      <label className="upload-label-v2" title="Upload Video">
        🎬
        <input type="file" accept="video/*" style={{ display: 'none' }} onChange={(e) => handleMedia(e, 'video')} />
      </label>
      <label className="upload-label-v2" title="Upload Document">
        📄
        <input type="file" accept=".pdf,.doc,.docx,.txt" style={{ display: 'none' }} onChange={(e) => handleMedia(e, 'document')} />
      </label>

      <button onClick={handleSummarize} title="Summarize Chat" className="summarize-btn-v2" disabled={isSummarizing}>
        {isSummarizing ? '🧠' : '✨'}
      </button>

      <input
        className="input-message-v2"
        placeholder="Type a message"
        value={newMessage}
        onChange={(e) => setNewMessage(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={isModerating || isAiThinking}
      />

      <button className="emoji-btn-v2" onClick={() => setShowEmoji(p => !p)}>😊</button>
    <button
  className="send-btn-v2"
  onClick={sendMessage}
  disabled={isModerating || isAiThinking || !newMessage.trim()}
>
  {isModerating ? '...' : 'Send'}
</button>

      {showEmoji && (
        <div className="emoji-wrapper-v2">
          <EmojiPicker onEmojiClick={handleEmojiClick} />
        </div>
      )}
    </>
  )}
</div>
            )}


            <div className="group-action-buttons-v2">
  <button onClick={handleLeaveGroup}>Leave</button>
  <button
    className="files-btn"
    onClick={() => setShowFilesSection((prev) => !prev)}
  >
    {showFilesSection ? "Back to Chat" : "Files"}
  </button>
              <button onClick={() => { setGroup(null); setShowFilesSection(false); setDisplayingHomeView(true); }} className="btn-v2">Home</button>


              {(isAdmin || isCoAdmin) && (
                <button
                  className="admin-btn-v2"
                  onClick={() => {
                    console.log("--- Admin Panel Button Clicked Debug ---");
                    console.log("Group state when button clicked (passed to AdminPanel):", group);
                    console.log("currentUser when button clicked:", currentUser);
                    console.log("isAdmin when button clicked:", isAdmin);
                    console.log("isCoAdmin when button clicked:", isCoAdmin);
                    console.log("---------------------------------------");
                    setShowAdminPanel(true);
                  }}
                >
                  {isAdmin ? "Admin Panel" : "Co-Admin Panel"}
                </button>
              )}
            </div>


            {showRemoveUserModal && (
              <div className="remove-user-modal-overlay">
                <div className="remove-user-modal-content">
                  <h3>Select Member to Remove</h3>


                  <select
                    className="admin-input"
                    onChange={(e) => {
                      const selected = membersInfo[e.target.value];
                      setSelectedUserForRemoval(selected);
                    }}
                    value={selectedUserForRemoval?.id || ""}
                  >
                    <option value="" disabled>Select a user</option>
                    {Object.values(membersInfo)
                      .filter(
                        (member) => member.id !== currentUser.id && !(isCoAdmin && member.id === group?.admin)
                      )
                      .map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.username}
                        </option>
                      ))}
                  </select>


                  {selectedUserForRemoval && (
                    <div className="confirmation-actions">
                      <p className="confirmation-message">
                        Are you sure you want to remove{" "}
                        <span className="selected-username">
                          {selectedUserForRemoval.username}
                        </span>
                        ?
                      </p>
                      <div className="action-buttons">
                        <button
                          className="confirm-remove-btn"
                          onClick={() => handleRemoveUser(selectedUserForRemoval)}
                        >
                          Confirm Removal
                        </button>
                        <button
                          className="cancel-btn-v2"
                          onClick={() => setSelectedUserForRemoval(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}


                  <button
                    onClick={handleCloseRemoveUserModal}
                    className="cancel-btn-v2"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}


            {(isAdmin || isCoAdmin) && showAdminPanel && (
              <GroupAdminPanel
                group={group}
                membersInfo={membersInfo}
                currentUser={currentUser}
                onClose={() => setShowAdminPanel(false)}
                onGroupUpdate={handleGroupUpdateFromAdminPanel}
                isAdmin={isAdmin}
                isCoAdmin={isCoAdmin}
                onRemoveUser={(user) => {
                  setSelectedUserForRemoval(user);
                  setShowRemoveUserModal(true);
                }}
                onDeleteGroup={handleDeleteGroup}
              />
            )}
          </>
        )}


        {showConfetti && <Confetti />}

        {showInteractiveMenu && (
          <div className="interactive-menu-overlay" onClick={() => setShowInteractiveMenu(false)}>
              <div className="interactive-menu-content" onClick={(e) => e.stopPropagation()}>
                  <button
                      className="interactive-menu-btn"
                      onClick={() => { setShowPollModal(true); setShowInteractiveMenu(false); }}
                  >
                      Create Poll
                  </button>
                  <button
                      className="interactive-menu-btn"
                      onClick={() => { setShowQuizModal(true); setShowInteractiveMenu(false); }}
                  >
                      Create Quiz
                  </button>
                  <button
                      className="interactive-menu-btn"
                      onClick={() => setShowInteractiveMenu(false)}
                  >
                      Cancel
                  </button>
              </div>
          </div>
        )}

        {showPollModal && (
          <div className="modal-overlay">
            <div className="modal-content">
              <button className="modal-close-btn" onClick={() => setShowPollModal(false)}>
                  X
              </button>
              <h3>Create a New Poll</h3>
              <input
                type="text"
                placeholder="Enter your poll question"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                className="input-v2"
              />
              <div className="poll-options-inputs">
                {pollOptions.map((option, index) => (
                  <div key={index} className="poll-option-input-wrapper">
                    <input
                      type="text"
                      placeholder={`Option ${index + 1}`}
                      value={option}
                      onChange={(e) => {
                        const newOptions = [...pollOptions];
                        newOptions[index] = e.target.value;
                        setPollOptions(newOptions);
                      }}
                      className="input-v2"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        className="remove-option-btn"
                        onClick={() => {
                          const newOptions = [...pollOptions];
                          newOptions.splice(index, 1);
                          setPollOptions(newOptions);
                        }}
                      >
                        -
                      </button>
                    )}
                  </div>
                ))}
                {pollOptions.length < 10 && (
                  <button className="add-option-btn btn-v2" onClick={() => setPollOptions([...pollOptions, ""])}>
                    + Add Option
                  </button>
                )}
              </div>
              <div className="modal-actions">
                <button className="btn-v2" onClick={createPoll}>
                  Create Poll
                </button>
              </div>
            </div>
          </div>
        )}


        {showQuizModal && (
          <div className="modal-overlay">
            <div className="modal-content">
              <button className="modal-close-btn" onClick={() => setShowQuizModal(false)}>
                  X
              </button>
              <h3>Create a New Quiz</h3>
              <input
                type="text"
                placeholder="Enter your quiz question"
                value={quizQuestion}
                onChange={(e) => setQuizQuestion(e.target.value)}
                className="input-v2"
              />
              <div className="quiz-options-inputs">
                {quizOptions.map((option, index) => (
                  <div key={index} className="quiz-option-creator">
                    <input
                      type="text"
                      placeholder={`Option ${index + 1}`}
                      value={option}
                      onChange={(e) => handleQuizOptionChange(index, e)}
                      className="input-v2 quiz-option-input"
                    />
                    <button
                        className={`correct-answer-btn ${correctAnswerIndex === index ? 'selected' : ''}`}
                        onClick={() => setCorrectAnswerIndex(index)}
                        title="Set as correct answer"
                    >
                        {correctAnswerIndex === index ? '✔️' : 'Set Correct'}
                    </button>
                    {quizOptions.length > 2 && (
                      <button
                        className="remove-option-btn"
                        onClick={() => handleRemoveQuizOption(index)}
                      >
                        -
                      </button>
                    )}
                  </div>
                ))}
                {quizOptions.length < 5 && (
                  <button className="btn-v2" onClick={handleAddQuizOption}>
                    + Add Option
                  </button>
                )}
              </div>
              <div className="modal-actions">
                <button className="btn-v2" onClick={createQuiz}>
                  Create Quiz
                </button>
              </div>
            </div>
          </div>
        )}


        {showMediaModal && selectedMedia && (
          <div className="modal-overlay" onClick={closeMediaModal}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <button onClick={closeMediaModal} className="modal-close-btn">
                X
              </button>
              <div className="media-display-wrapper">
                {selectedMedia.type === "image" ? (
                  <img
                    src={selectedMedia.url}
                    alt="Full size media"
                  />
                ) : selectedMedia.type === "video" ? (
                  <video
                    src={selectedMedia.url}
                    controls
                  >
                    Your browser does not support the video tag.
                  </video>
                ) : null}
              </div>
              <div className="media-modal-actions">
                <button onClick={handleShare} className="media-action-btn share-btn">
                  Share
                </button>
                <button onClick={handleDownload} className="media-action-btn share-btn">
                  Download
                </button>
              </div>
            </div>
          </div>
        )}


        {showVotersModal && (
          <div className="modal-overlay" onClick={() => setShowVotersModal(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => setShowVotersModal(false)} className="modal-close-btn">
                X
              </button>
              <h3>Voters</h3>
              {selectedPollVoters.length > 0 ? (
                <ul className="voters-list">
                  {selectedPollVoters.map((voter, index) => (
                    <li key={index}>{voter}</li>
                  ))}
                </ul>
              ) : (
                <p>No votes yet.</p>
              )}
            </div>
          </div>
        )}

            {showVotersModal && (
          <div className="modal-overlay" onClick={() => setShowVotersModal(false)}>
            {/* ... existing voters modal content ... */}
          </div>
        )}

        {showInviteModal && (
          <div className="modal-overlay" onClick={() => setShowInviteModal(false)}>
              <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                  <button className="modal-close-btn" onClick={() => setShowInviteModal(false)}>X</button>
                  <h3>Group Invite Link</h3>
                  <p>Share this link to invite others to "{group?.name}".</p>
                  <input
                      type="text"
                      value={inviteLink}
                      readOnly
                      className="input-v2"
                      style={{ cursor: 'copy', marginTop: '1rem' }}
                  />
                  <div className="modal-actions" style={{ marginTop: '1rem' }}>
                      <button className="btn-v2" onClick={copyInviteLink}>
                          Copy Link
                      </button>
                  </div>
              </div>
          </div>
        )}

      </div>
    </div>
  );
};


export default GroupChatV2;