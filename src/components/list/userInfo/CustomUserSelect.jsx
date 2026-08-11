// components/groupchat/CustomUserSelect.jsx
import React, { useState, useRef, useEffect } from 'react';
import './CustomUserSelect.css'; // Link to its CSS

const CustomUserSelect = ({ users, onSelectUser, selectedUser }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleToggle = () => {
    setIsOpen(!isOpen);
  };

  const handleOptionClick = (user) => {
    onSelectUser(user); // Pass the full user object back to parent
    setIsOpen(false);
  };

  return (
    <div className="custom-select-container" ref={dropdownRef}>
      <div className="select-selected" onClick={handleToggle}>
        {selectedUser ? (
          <div className="selected-user-content">
            <img src={selectedUser.avatar || "./avatar.png"} alt="User Avatar" className="option-avatar" />
            <span className={selectedUser.isAdmin ? "admin-name" : ""}>
              {selectedUser.username} {selectedUser.isAdmin && "(Admin)"}
            </span>
          </div>
        ) : (
          <span className="placeholder-text">Select a user...</span>
        )}
        <span className={`dropdown-arrow ${isOpen ? "open" : ""}`}>&#9660;</span> {/* Unicode down arrow */}
      </div>

      {isOpen && (
        <div className="select-items">
          {users.length > 0 ? (
            users.map((user) => (
              <div
                key={user.id}
                className="select-item"
                onClick={() => handleOptionClick(user)}
              >
                <img src={user.avatar || "./avatar.png"} alt="User Avatar" className="option-avatar" />
                <span className={user.isAdmin ? "admin-name" : ""}>
                  {user.username} {user.isAdmin && "(Admin)"}
                </span>
              </div>
            ))
          ) : (
            <div className="no-users-message">No other members to remove.</div>
          )}
        </div>
      )}
    </div>
  );
};

export default CustomUserSelect;