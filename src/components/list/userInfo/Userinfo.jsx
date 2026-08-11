import React, { useState, useRef, useEffect } from 'react';
import "./userInfo.css";
import { useUserStore } from '../../../lib/userStore';
import { signOut } from 'firebase/auth';
import { auth } from '../../../lib/firebase';
import { useNavigate } from 'react-router-dom';
import { doc, updateDoc, serverTimestamp, deleteField } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import upload from '../../../lib/upload';

const Userinfo = () => {
  const { currentUser, refreshCurrentUser } = useUserStore();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [editProfileModalOpen, setEditProfileModalOpen] = useState(false);
  const [editBioModalOpen, setEditBioModalOpen] = useState(false);
  const [avatarOptionsOpen, setAvatarOptionsOpen] = useState(false); // NEW: State for avatar click options

  // Profile Edit States
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [newUsername, setNewUsername] = useState(currentUser?.username || "");

  // Bio Edit State
  const [newBio, setNewBio] = useState(currentUser?.bio || "");

  // New Status States
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusFile, setStatusFile] = useState(null);
  const [statusPreviewUrl, setStatusPreviewUrl] = useState(null);
  const [statusMediaType, setStatusMediaType] = useState(''); // 'image' or 'video'
  const [showStatusOptions, setShowStatusOptions] = useState(false);

  const [loading, setLoading] = useState(false);

  // State for the large avatar modal (re-introduced or newly defined)
  const [largeAvatarModalOpen, setLargeAvatarModalOpen] = useState(false);


  const dropdownRef = useRef(null);
  const statusOptionsRef = useRef(null);
  // const avatarOptionsRef = useRef(null); // Keep this ref if you still need it for very specific internal dropdown clicks,
                                           // but for outside clicks and toggling, the logic below is more robust.
  const avatarWrapperRef = useRef(null); // NEW: Ref for the avatar wrapper itself

  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await signOut(auth);
      useUserStore.getState().clearUserInfo();
      navigate("/login");
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const handleGroupChat = () => {
    setDropdownOpen(false);
    navigate("/group");
  };

  const handleEditProfile = () => {
    setDropdownOpen(false);
    setEditProfileModalOpen(true);
    setNewUsername(currentUser?.username || "");
    setFile(null);
    setPreviewUrl(null);
  };

  const handleEditBio = () => {
    setEditBioModalOpen(true);
    setNewBio(currentUser?.bio || "");
  };

  const handleStatusClick = () => {
    setDropdownOpen(false);
    setStatusModalOpen(true);
    setStatusFile(null);
    setStatusPreviewUrl(null);
    setStatusMediaType('');
    setShowStatusOptions(false);
    setAvatarOptionsOpen(false); // Close avatar options when status modal opens
  };

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (!selected) return;
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const handleStatusFileChange = (e) => {
    const selected = e.target.files[0];
    if (!selected) return;

    if (selected.type.startsWith('image/')) {
      setStatusMediaType('image');
    } else if (selected.type.startsWith('video/')) {
      setStatusMediaType('video');
    } else {
      alert("Unsupported file type. Please upload an image or video.");
      setStatusFile(null);
      setStatusPreviewUrl(null);
      setStatusMediaType('');
      return;
    }

    setStatusFile(selected);
    setStatusPreviewUrl(URL.createObjectURL(selected));
  };

  const handleSaveProfileChanges = async () => {
    setLoading(true);
    try {
      const userDocRef = doc(db, "users", currentUser.id);
      let updateData = {};
      let changesMade = false;

      if (file) {
        const imgUrl = await upload(file);
        updateData.avatar = imgUrl;
        changesMade = true;
      }

      if (newUsername.trim() !== currentUser?.username) {
        if (!newUsername.trim()) {
          alert("Username cannot be empty.");
          setLoading(false);
          return;
        }
        updateData.username = newUsername.trim();
        changesMade = true;
      }

      if (changesMade) {
        await updateDoc(userDocRef, updateData);
        refreshCurrentUser();
        alert("Profile updated successfully!");
        setEditProfileModalOpen(false);
      } else {
        alert("No changes detected to save.");
      }

    } catch (err) {
      console.error("Error updating profile:", err);
      alert(`Failed to update profile: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBio = async () => {
    setLoading(true);
    try {
      if (newBio.trim() === currentUser?.bio?.trim()) {
        alert("No changes detected in bio.");
        setLoading(false);
        return;
      }

      const userDocRef = doc(db, "users", currentUser.id);
      await updateDoc(userDocRef, { bio: newBio.trim() });
      refreshCurrentUser();
      alert("Bio updated successfully!");
      setEditBioModalOpen(false);
    } catch (err) {
      console.error("Error updating bio:", err);
      alert(`Failed to update bio: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveStatus = async () => {
    setLoading(true);
    try {
      if (!statusFile) {
        alert("Please select a file for your status.");
        setLoading(false);
        return;
      }

      const statusUrl = await upload(statusFile);

      const userDocRef = doc(db, "users", currentUser.id);
      await updateDoc(userDocRef, {
        status: {
          url: statusUrl,
          type: statusMediaType,
          timestamp: serverTimestamp(),
        },
      });
      refreshCurrentUser();
      alert("Status updated successfully!");
      setStatusModalOpen(false);
      setStatusFile(null);
      setStatusPreviewUrl(null);
      setStatusMediaType('');
    } catch (err) {
      console.error("Error uploading status:", err);
      alert(`Failed to upload status: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStatus = async () => {
    const confirmDelete = window.confirm("Are you sure you want to delete your status? This action cannot be undone.");
    if (!confirmDelete) {
      return;
    }

    setLoading(true);
    try {
      const userDocRef = doc(db, "users", currentUser.id);
      await updateDoc(userDocRef, {
        status: deleteField()
      });
      refreshCurrentUser();
      alert("Status deleted successfully!");
      setStatusModalOpen(false);
      setShowStatusOptions(false);
    } catch (err) {
      console.error("Error deleting status:", err);
      alert(`Failed to delete status: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const isStatusActive = (status) => {
    if (!status || !status.timestamp) return false;
    const twentyFourHoursAgo = Date.now() - (24 * 60 * 60 * 1000);
    return status.timestamp.toMillis() > twentyFourHoursAgo;
  };

  // NEW: handleAvatarClick now opens options (and closes others)
  const handleAvatarClick = () => {
    setAvatarOptionsOpen(prev => !prev); // Toggle visibility
    setDropdownOpen(false); // Close main dropdown
    setShowStatusOptions(false); // Close status options if open
  };

  // NEW: Function to display large avatar directly
  const handleSeeProfilePhoto = () => {
    setAvatarOptionsOpen(false); // Close options
    setLargeAvatarModalOpen(true);
  };

  // NEW: Function to view status
  const handleViewStatus = () => {
    setAvatarOptionsOpen(false); // Close options
    if (isStatusActive(currentUser?.status)) {
      setStatusModalOpen(true); // If status is active, open the status modal to display it
    } else {
      alert("You don't have an active status right now. Set one!");
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      // Close main dropdown if click is outside of it
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
      // Close status options dropdown if click is outside of it
      if (statusOptionsRef.current && !statusOptionsRef.current.contains(e.target)) {
        setShowStatusOptions(false);
      }

      // MODIFIED: Close avatar options only if the click is outside its container (avatarWrapperRef)
      // The toggle logic for avatarOptionsOpen is handled by handleAvatarClick directly
      // This specifically ensures that clicking *outside* the avatar area closes it,
      // but clicking *on* the avatar area triggers the toggle through handleAvatarClick.
      if (avatarWrapperRef.current && !avatarWrapperRef.current.contains(e.target)) {
        setAvatarOptionsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []); // Empty dependency array as effects don't depend on state variables here for cleanup

  const closeEditProfileModal = () => {
    setEditProfileModalOpen(false);
    setFile(null);
    setPreviewUrl(null);
  };

  const closeEditBioModal = () => {
    setEditBioModalOpen(false);
  };

  const closeStatusModal = () => {
    setStatusModalOpen(false);
    setStatusFile(null);
    setStatusPreviewUrl(null);
    setStatusMediaType('');
    setShowStatusOptions(false);
  };

  const closeLargeAvatarModal = () => { // NEW: Close function for large avatar
    setLargeAvatarModalOpen(false);
  };


  const isSaveProfileDisabled = loading || (
    !file && newUsername.trim() === currentUser?.username
  );

  const isSaveBioDisabled = loading || (
    newBio.trim() === (currentUser?.bio || "")
  );

  const isSaveStatusDisabled = loading || !statusFile;

  // Determine if the status ring should be visible
  const shouldShowStatusRing = isStatusActive(currentUser?.status);

  return (
    <div className='userInfo'>
      <div className="user">
        <div
          className={`avatar-wrapper ${shouldShowStatusRing ? 'has-active-status' : ''}`}
          onClick={handleAvatarClick} // <--- onClick IS NOW HERE
          style={{ cursor: 'pointer' }}
          ref={avatarWrapperRef} // <--- REF IS NOW HERE
        >
          <img
            src={currentUser?.avatar || "./avatar.png"}
            alt='User Avatar'
            // onClick={handleAvatarClick} <--- REMOVED from img tag
          />
          {avatarOptionsOpen && (
            <div className="avatar-options-dropdown"> {/* No ref needed directly here as avatarWrapperRef handles click outside */}
              <button className="dropdown-item" onClick={handleSeeProfilePhoto}>
                See Profile Photo
              </button>
              <button className="dropdown-item" onClick={handleViewStatus}>
                View Status
                {shouldShowStatusRing && <span className="status-indicator">●</span>} {/* Small dot for active status */}
              </button>
            </div>
          )}
        </div>
        <div className="user-details">
          <h2>{currentUser?.username}</h2>
          {currentUser?.bio && <p className="user-bio-display">{currentUser.bio}</p>}
          {currentUser?.isAdmin && (
            <span className="admin-label">Admin</span>
          )}
        </div>
      </div>

      <div className="icons">
        <div className="more-wrapper" ref={dropdownRef}>
          <img
            src="./more.png"
            alt='Options'
            onClick={() => {
              setDropdownOpen(!dropdownOpen);
              setAvatarOptionsOpen(false); // Close avatar options when main dropdown opens
              setShowStatusOptions(false); // Close status options when main dropdown opens
            }}
          />
          {dropdownOpen && (
            <div className="dropdown">
              <button className="dropdown-item" onClick={handleGroupChat}>
                Group Chat
              </button>
              <button className="dropdown-item" onClick={handleEditProfile}>
                Edit Profile
              </button>
              <button className="dropdown-item" onClick={handleLogout}>
                Logout
              </button>
            </div>
          )}
        </div>
        <img
          src="./status.png"
          alt='Status'
          onClick={handleStatusClick}
          title="My Status"
        />
        <img
          src="./edit.png"
          alt='Edit Bio'
          onClick={handleEditBio}
          className="edit-bio-icon"
          title="Edit Bio"
        />
      </div>

      {/* Edit Profile Modal (for Avatar and Username) */}
      {editProfileModalOpen && (
        <div className='edit-profile-overlay'>
          <div className="edit-profile-inline">
            <h3>Edit Profile</h3>

            <div className="edit-section">
              <h4>Profile Picture</h4>
              <input type="file" accept="image/*" onChange={handleFileChange} />
              {(previewUrl || currentUser?.avatar) && (
                <img
                  src={previewUrl || currentUser?.avatar}
                  alt="Preview"
                  className="avatar-preview"
                />
              )}
            </div>

            <div className="edit-section">
              <h4>Username</h4>
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Enter new username"
              />
            </div>

            <button onClick={handleSaveProfileChanges} disabled={isSaveProfileDisabled}>
              {loading ? "Saving..." : "Save Profile Changes"}
            </button>

            <button onClick={closeEditProfileModal} className="cancel-button">Close</button>
          </div>
        </div>
      )}

      {/* New Edit Bio Modal */}
      {editBioModalOpen && (
        <div className='edit-profile-overlay'>
          <div className="edit-profile-inline">
            <h3>Edit Bio</h3>

            <div className="edit-section">
              <h4>Your Bio</h4>
              <textarea
                value={newBio}
                onChange={(e) => setNewBio(e.target.value)}
                placeholder="Tell us about yourself..."
                rows="5"
                maxLength="200"
              />
              <small>{newBio.length}/200</small>
            </div>

            <button onClick={handleSaveBio} disabled={isSaveBioDisabled}>
              {loading ? "Saving..." : "Save Bio"}
            </button>

            <button onClick={closeEditBioModal} className="cancel-button">Close</button>
          </div>
        </div>
      )}

      {/* New Status Modal */}
      {statusModalOpen && (
        <div className='edit-profile-overlay'>
          <div className="edit-profile-inline status-modal-content">
            <h3>My Status</h3>

            {isStatusActive(currentUser?.status) ? (
              <div className="current-status-display">
                <div className="status-header">
                    <h4>Your Current Status (Active)</h4>
                    <div className="status-options-wrapper" ref={statusOptionsRef}>
                        <img
                            src="./more.png"
                            alt="Status Options"
                            className="status-options-icon"
                            onClick={() => setShowStatusOptions(!showStatusOptions)}
                        />
                        {showStatusOptions && (
                            <div className="status-options-dropdown">
                                <button
                                    onClick={handleDeleteStatus}
                                    disabled={loading}
                                    className="delete-status-button"
                                >
                                    {loading ? "Deleting..." : "Delete Status"}
                                </button>
                                <button
                                    onClick={() => alert("Share Status Clicked!")}
                                    disabled={loading}
                                    className="share-status-button"
                                >
                                    Share Status (Coming Soon)
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {currentUser.status.type === 'image' ? (
                  <img src={currentUser.status.url} alt="Current Status" className="status-preview" />
                ) : (
                  <video src={currentUser.status.url} controls className="status-preview" />
                )}
                <p className="status-timestamp">
                  Uploaded: {new Date(currentUser.status.timestamp.toMillis()).toLocaleString()}
                </p>
                <p className="status-note">Status will expire 24 hours after upload.</p>
              </div>
            ) : (
              <div className="no-status-display">
                <h4>No Active Status</h4>
                <p>Upload an image or video to share your status for 24 hours.</p>
              </div>
            )}

            <div className="edit-section status-upload-section">
              <h4>Upload New Status</h4>
              <input
                type="file"
                accept="image/*,video/*"
                onChange={handleStatusFileChange}
              />
              {statusPreviewUrl && (
                statusMediaType === 'image' ? (
                  <img src={statusPreviewUrl} alt="Status Preview" className="status-preview" />
                ) : (
                  <video src={statusPreviewUrl} controls className="status-preview" />
                )
              )}
            </div>

            <button onClick={handleSaveStatus} disabled={isSaveStatusDisabled}>
              {loading ? "Uploading..." : "Set Status"}
            </button>

            <button onClick={closeStatusModal} className="cancel-button">Close</button>
          </div>
        </div>
      )}

      {/* Large Avatar Display Modal (now triggered by "See Profile Photo" option) */}
      {largeAvatarModalOpen && currentUser?.avatar && (
        <div className="large-avatar-overlay" onClick={closeLargeAvatarModal}>
          <img src={currentUser.avatar} alt="Large User Avatar" className="large-avatar-img" />
        </div>
      )}
    </div>
  );
};

export default Userinfo;