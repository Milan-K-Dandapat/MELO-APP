import React, { useEffect, useState, useRef } from 'react';
import "./chatList.css";
import AddUser from './addUser/addUser';
import { useUserStore } from '../../../lib/userStore';
import { doc, getDoc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { useChatStore } from '../../../lib/chatStore';

import plusIcon from '../../../../public/plus.png';
import myDetailsIcon from '../../../../public/my-details-icon.png';

const ChatList = ({ setShowChatList }) => {
  const [chats, setChats] = useState([]);
  const [addMode, setAddMode] = useState(false);
  const [input, setInput] = useState("");
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [openChatMenuId, setOpenChatMenuId] = useState(null);
  const [showHiddenChats, setShowHiddenChats] = useState(false);
  const [showMyDetails, setShowMyDetails] = useState(false);

  // NEW STATES FOR FOLLOWERS/FOLLOWING LISTS
  const [showFollowersList, setShowFollowersList] = useState(false);
  const [showFollowingList, setShowFollowingList] = useState(false);
  const [followersData, setFollowersData] = useState([]);
  const [followingData, setFollowingData] = useState([]);
  const [loadingFollows, setLoadingFollows] = useState(false); // To show loading state

  const { currentUser } = useUserStore();
  const { chatId, changeChat, resetChat } = useChatStore();

  const cameraInputRef = useRef(null);

  const SELF_CHAT_RECEIVER_ID_PREFIX = "_SELF_CHAT_";

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (!currentUser?.id) return;

    const unSub = onSnapshot(doc(db, "userchats", currentUser.id), async (res) => {
      const items = res.data()?.chats || [];

      const promises = items.map(async (item) => {
        if (item.receiverId.startsWith(SELF_CHAT_RECEIVER_ID_PREFIX)) {
          return {
            ...item,
            user: {
              id: currentUser.id,
              username: "My Notes",
              avatar: currentUser.avatar || "./avatar.png",
              isSelfChat: true,
            },
          };
        } else {
          const userDocRef = doc(db, "users", item.receiverId);
          const userDocSnap = await getDoc(userDocRef);
          
          const user = userDocSnap.exists() ? userDocSnap.data() : { username: "Unknown User", avatar: "./avatar.png" }; 
          
          return { ...item, user };
        }
      });

      const chatData = await Promise.all(promises);
      setChats(chatData.sort((a, b) => b.updatedAt - a.updatedAt));
    });

    return () => {
      unSub();
    };
  }, [currentUser?.id, currentUser?.avatar]);

  const handleSelect = async (chat) => {
    setOpenChatMenuId(null);

    const userChats = chats.map(item => {
      const { user, ...rest } = item;
      return rest;
    });

    const chatIndex = userChats.findIndex(item => item.chatId === chat.chatId);
    if (chatIndex > -1) {
      userChats[chatIndex].isSeen = true;
    }

    const userChatsRef = doc(db, "userchats", currentUser.id);

    try {
      await updateDoc(userChatsRef, {
        chats: userChats,
      });
      changeChat(chat.chatId, chat.user);

      if (isMobile && setShowChatList) {
        setShowChatList(false);
      }

    } catch (err) {
      console.log(err);
    }
  };

  const handleRemoveChat = async (e, chatToRemove) => {
    e.stopPropagation();
    setOpenChatMenuId(null);

    const confirmMessage = chatToRemove.user.isSelfChat
      ? `Are you sure you want to delete your notes? This will remove the "My Notes" chat.`
      : `Are you sure you want to remove chat with ${chatToRemove.user.username}? This will delete the chat from your list.`;
    
    const confirmed = window.confirm(confirmMessage);
    if (!confirmed) {
      return;
    }

    try {
      const userChatsRef = doc(db, "userchats", currentUser.id);
      const userChatsSnap = await getDoc(userChatsRef);

      if (userChatsSnap.exists()) {
        const userData = userChatsSnap.data();
        const updatedChats = userData.chats.filter(
          (chat) => chat.chatId !== chatToRemove.chatId
        );

        await updateDoc(userChatsRef, { chats: updatedChats });
        setChats(prevChats => prevChats.filter(chat => chat.chatId !== chatToRemove.chatId));

        if (chatId === chatToRemove.chatId) {
          resetChat();
        }

        console.log(`Chat ${chatToRemove.user.isSelfChat ? 'notes' : 'with ' + chatToRemove.user.username} removed successfully.`);
      }
    } catch (err) {
      console.error("Error removing chat:", err);
    }
  };

  const handleHideChat = async (e, chatToHide) => {
    e.stopPropagation();
    setOpenChatMenuId(null);

    if (chatToHide.user.isSelfChat) {
        alert("You cannot hide 'My Notes'. You can only delete it.");
        return;
    }

    try {
      const userChatsRef = doc(db, "userchats", currentUser.id);
      const userChatsSnap = await getDoc(userChatsRef);

      if (userChatsSnap.exists()) {
        const userData = userChatsSnap.data();
        const updatedChats = userData.chats.map(chat =>
          chat.chatId === chatToHide.chatId ? { ...chat, isHidden: true } : chat
        );

        await updateDoc(userChatsRef, { chats: updatedChats });
        setChats(prevChats => prevChats.map(chat =>
            chat.chatId === chatToHide.chatId ? { ...chat, isHidden: true } : chat
        ));

        if (chatId === chatToHide.chatId) {
            resetChat();
        }

        console.log(`Chat with ${chatToHide.user.username} hidden successfully.`);
      }
    } catch (err) {
      console.error("Error hiding chat:", err);
    }
  };

  const handleUnhideChat = async (e, chatToUnhide) => {
    e.stopPropagation();
    setOpenChatMenuId(null);

    try {
      const userChatsRef = doc(db, "userchats", currentUser.id);
      const userChatsSnap = await getDoc(userChatsRef);

      if (userChatsSnap.exists()) {
        const userData = userChatsSnap.data();
        const updatedChats = userData.chats.map(chat =>
          chat.chatId === chatToUnhide.chatId ? { ...chat, isHidden: false } : chat
        );

        await updateDoc(userChatsRef, { chats: updatedChats });
        setChats(prevChats => prevChats.map(chat =>
            chat.chatId === chatToUnhide.chatId ? { ...chat, isHidden: false } : chat
        ));

        console.log(`Chat with ${chatToUnhide.user.username} unhidden successfully.`);
        setShowHiddenChats(false);
      }
    } catch (err) {
      console.error("Error unhiding chat:", err);
    }
  };


  const filteredChats = chats.filter((c) =>
    c.user && c.user.username.toLowerCase().includes(input.toLowerCase())
  );

  const displayedChats = showHiddenChats
    ? filteredChats.filter(chat => chat.isHidden)
    : filteredChats.filter(chat => !chat.isHidden);

  const showActionButtons = chatId === null && !addMode;

  const handleCameraClick = () => {
    cameraInputRef.current.click();
  };

  const handlePhotoCapture = (event) => {
    const file = event.target.files[0];
    if (file) {
      console.log("Photo captured:", file);
      event.target.value = '';
    }
  };

  // NEW: Function to fetch user details (followers/following)
  const fetchUsersByIds = async (ids) => {
    setLoadingFollows(true);
    const users = [];
    for (const id of ids) {
      try {
        const userDocRef = doc(db, "users", id);
        const userDocSnap = await getDoc(userDocRef);
        if (userDocSnap.exists()) {
          users.push(userDocSnap.data());
        }
      } catch (err) {
        console.error(`Error fetching user ${id}:`, err);
      }
    }
    setLoadingFollows(false);
    return users;
  };

  // Handler for opening My Details popup
  const handleMyDetailsClick = async () => {
    setShowMyDetails(true);
    // Reset lists when opening
    setShowFollowersList(false);
    setShowFollowingList(false);
  };

  // NEW: Handlers for showing followers/following lists
  const handleShowFollowers = async () => {
    if (!showFollowersList) { // Only fetch if not already showing
      const ids = currentUser.followers || [];
      const data = await fetchUsersByIds(ids);
      setFollowersData(data);
    }
    setShowFollowersList(!showFollowersList); // Toggle visibility
    setShowFollowingList(false); // Hide other list
  };

  const handleShowFollowing = async () => {
    if (!showFollowingList) { // Only fetch if not already showing
      const ids = currentUser.following || [];
      const data = await fetchUsersByIds(ids);
      setFollowingData(data);
    }
    setShowFollowingList(!showFollowingList); // Toggle visibility
    setShowFollowersList(false); // Hide other list
  };


  return (
    <div className='chatList'>
      <div className="search">
        <div className="searchBar">
          <img src="./search.png" alt="Search Icon" />
          <input type="text" placeholder="Search" onChange={(e) => setInput(e.target.value)} />
        </div>
        {!isMobile && (
          <img
            src={plusIcon}
            alt="Add User"
            className="add-user-icon"
            onClick={() => setAddMode(true)}
            style={{ cursor: 'pointer', marginLeft: '10px' }}
          />
        )}
      </div>

      {showMyDetails && (
        <div className="my-details-popup-overlay">
          <div className="my-details-popup">
            <button className="close-button" onClick={() => setShowMyDetails(false)}>X</button>
            <h2>My Profile</h2>
            <div className="profile-info">
              <img src={currentUser.avatar || "./avatar.png"} alt="User Avatar" className="profile-avatar" />
              <h3>{currentUser.username}</h3>
              <p>Email: {currentUser.email}</p>
              <div className="follow-stats">
                {/* Clickable Follower/Following counts */}
                <p>
                  Followers: {" "}
                  <span onClick={handleShowFollowers} className="clickable-count">
                    {currentUser.followers ? currentUser.followers.length : 0}
                  </span>
                </p>
                <p>
                  Following: {" "}
                  <span onClick={handleShowFollowing} className="clickable-count">
                    {currentUser.following ? currentUser.following.length : 0}
                  </span>
                </p>
              </div>

              {/* NEW: Conditional rendering for Followers/Following lists */}
              {loadingFollows && <p>Loading users...</p>}
              {showFollowersList && !loadingFollows && (
                <div className="followers-list">
                  <h4>Followers:</h4>
                  {followersData.length > 0 ? (
                    <ul>
                      {followersData.map(user => (
                        <li key={user.id} className="user-list-item">
                          <img src={user.avatar || "./avatar.png"} alt={user.username} className="user-list-avatar" />
                          <span>{user.username}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No followers yet.</p>
                  )}
                </div>
              )}

              {showFollowingList && !loadingFollows && (
                <div className="following-list">
                  <h4>Following:</h4>
                  {followingData.length > 0 ? (
                    <ul>
                      {followingData.map(user => (
                        <li key={user.id} className="user-list-item">
                          <img src={user.avatar || "./avatar.png"} alt={user.username} className="user-list-avatar" />
                          <span>{user.username}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>Not following anyone yet.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="chat-list-toggle">
        {showHiddenChats ? (
          <button onClick={() => setShowHiddenChats(false)}>
            <img src="./avatar.png" alt="Back to Active" style={{ width: '20px', height: '20px', marginRight: '5px' }} />
            Active Chats
          </button>
        ) : (
          <button onClick={() => setShowHiddenChats(true)}>
            Hidden Chats ({chats.filter(c => c.isHidden).length})
          </button>
        )}
      </div>

      {displayedChats.length === 0 && (
        <div className="no-chats-message">
          {showHiddenChats ? "No hidden chats." : "No active chats found."}
        </div>
      )}

      <div className="chatList-scroll-area">
        {displayedChats.map((chat) => (
          <div className="item" key={chat.chatId}
               onClick={() => handleSelect(chat)}
               style={{
                 backgroundColor: chat?.isSeen ? "transparent" : "#5183fe",
               }}
          >
            <img src={
              chat.user?.isSelfChat
                ? currentUser.avatar || "./avatar.png"
                : currentUser.blocked.includes(chat.user?.id)
                  ? "./avatar.png"
                  : chat.user?.avatar || "./avatar.png"
            } alt="User Avatar" />
            <div className="texts">
              <span>
                {chat.user?.isSelfChat
                  ? "My Notes"
                  : currentUser.blocked.includes(chat.user?.id)
                    ? "User"
                    : chat.user?.username || "Unknown User"}
              </span>
              <p>
                {chat.lastMessage
                  ? chat.lastMessage.length > 30
                    ? chat.lastMessage.substring(0, 30) + "..."
                    : chat.lastMessage
                  : "Say hello 👋"}
              </p>
            </div>
            <div className="chat-options-trigger" onClick={(e) => {
                e.stopPropagation();
                setOpenChatMenuId(openChatMenuId === chat.chatId ? null : chat.chatId);
            }}>
                <img src="./melo logo.png" alt="Options" style={{ width: '20px', height: '20px', cursor: 'pointer' }} />
            </div>

            {openChatMenuId === chat.chatId && (
                <div className="chat-options-menu">
                    {showHiddenChats ? (
                        <button onClick={(e) => handleUnhideChat(e, chat)}>Unhide Chat</button>
                    ) : (
                        <>
                            {chat.user?.isSelfChat ? (
                                <button onClick={(e) => handleRemoveChat(e, chat)}>Delete Notes</button>
                            ) : (
                                <>
                                    <button onClick={(e) => handleHideChat(e, chat)}>Hide Chat</button>
                                    <button onClick={(e) => handleRemoveChat(e, chat)}>Remove User</button>
                                </>
                            )}
                        </>
                    )}
                </div>
            )}
          </div>
        ))}
      </div>

      {addMode && <AddUser onClose={() => setAddMode(false)} />}

      {showActionButtons && (
        <div className="chat-action-buttons">
          <button className="chat-action-button my-details-button" onClick={handleMyDetailsClick}>
            <img src={myDetailsIcon} alt="My Details" />
          </button>
          <button className="chat-action-button add-chat-button" onClick={() => setAddMode(true)}>
            <img src="./plus.png" alt="Add User" />
          </button>
        </div>
      )}
    </div>
  );
};

export default ChatList;