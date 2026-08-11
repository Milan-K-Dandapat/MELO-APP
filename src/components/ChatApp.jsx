import React, { useState, useEffect } from 'react';
import ChatList from './ChatList';
import Chat from './Chat';
import Details from './Details';
import './ChatApp.css'; // Import the CSS file

const ChatApp = () => {
  const [selectedUser, setSelectedUser] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  // Update isMobile state on window resize
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleUserSelect = (user) => {
    setSelectedUser(user);
    if (isMobile) {
      // On mobile, hide ChatList and Details when a user is selected
      setShowDetails(false);
    }
  };

  const handleShowDetails = () => {
    setShowDetails(true);
  };

  const handleBackToChatList = () => {
    setSelectedUser(null);
    setShowDetails(false);
  };

  return (
    <div className="chat-app">
      {/* Chat List */}
      {(!isMobile || !selectedUser) && (
        <div className="chat-list">
          <ChatList onUserSelect={handleUserSelect} />
        </div>
      )}

      {/* Chat Section */}
      {selectedUser && !showDetails && (
        <div className="chat-section">
          {/* Show back button on mobile */}
          {isMobile && (
            <button className="back-button" onClick={handleBackToChatList}>
              Back
            </button>
          )}
          {/* Show Details button on desktop */}
          {!isMobile && (
            <button className="details-button" onClick={handleShowDetails}>
              Details
            </button>
          )}
          <Chat user={selectedUser} />
        </div>
      )}

      {/* Details Section */}
      {selectedUser && showDetails && !isMobile && (
        <div className="details-section">
          <Details user={selectedUser} />
        </div>
      )}
    </div>
  );
};

export default ChatApp;
