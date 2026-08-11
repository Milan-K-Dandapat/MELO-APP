import React, { useState, useEffect } from 'react';
import { doc, updateDoc, arrayUnion, arrayRemove, getDoc } from 'firebase/firestore';
import { db } from '../../../lib/firebase'; 


const GroupAdminPanel = ({
  group,
  membersInfo,
  currentUser,
  onClose,
  onGroupUpdate,
  isAdmin,
  isCoAdmin,
  onRemoveUser,
  onDeleteGroup,
}) => {
  // State for editable group properties
  const [editedGroupName, setEditedGroupName] = useState(group?.name || '');
  const [editedTagline, setEditedTagline] = useState(group?.tagline || '');
  // State for rules and pinned messages
  const [rules, setRules] = useState(group?.rules || []);
  const [newRule, setNewRule] = useState('');
  const [pinnedMessageId, setPinnedMessageId] = useState(group?.pinnedMessageId || null);
  // State for editing a specific rule
  const [editingRuleIndex, setEditingRuleIndex] = useState(null);
  const [editedRuleText, setEditedRuleText] = useState('');

  // State for modal visibility and selected user for actions
  const [showPromoteDemoteModal, setShowPromoteDemoteModal] = useState(false);
  const [selectedUserForRoleChange, setSelectedUserForRoleChange] = useState(null);
  const [showTransferAdminModal, setShowTransferAdminModal] = useState(false);
  const [selectedUserForAdminTransfer, setSelectedUserForAdminTransfer] = useState(null);

  // Effect to update local state if the group prop changes
  useEffect(() => {
    if (group) {
      setEditedGroupName(group.name || '');
      setEditedTagline(group.tagline || '');
      setRules(group.rules || []);
      setPinnedMessageId(group.pinnedMessageId || null);
    }
  }, [group]);

  // Helper function to get sorted members for display and selection
  const getSortedMembersForAdminPanel = () => {
    if (!membersInfo) return [];
    const membersArray = Object.values(membersInfo).filter(
      (member) => member.id !== currentUser.id
    );

    return membersArray.sort((a, b) => {
      const aIsCoAdmin = group.coAdmins && group.coAdmins.includes(a.id);
      const bIsCoAdmin = group.coAdmins && group.coAdmins.includes(b.id);

      if (a.id === group.admin && b.id !== group.admin) return -1;
      if (b.id === group.admin && a.id !== group.admin) return 1;
      if (aIsCoAdmin && !bIsCoAdmin) return -1;
      if (bIsCoAdmin && !aIsCoAdmin) return 1;
      return a.username.localeCompare(b.username);
    });
  };

  // --- Group Property Management ---
  const handleUpdateGroupProperties = async () => {
    if (!group || (!isAdmin && !isCoAdmin)) {
      alert("You are not authorized to edit group properties.");
      return;
    }

    if (isCoAdmin && editedGroupName.trim() !== group.name.trim()) {
      alert("Only the admin can change the group name.");
      setEditedGroupName(group.name);
      return;
    }

    if (!editedGroupName.trim()) {
      alert("Group name cannot be empty.");
      return;
    }

    try {
      const groupDocRef = doc(db, "groups", group.id);
      await updateDoc(groupDocRef, {
        name: editedGroupName.trim(),
        tagline: editedTagline.trim(),
      });
      const updatedSnap = await getDoc(groupDocRef);
      if (updatedSnap.exists()) {
        onGroupUpdate({ id: group.id, ...updatedSnap.data() });
        alert("Group properties updated successfully!");
      } else {
        console.error("Failed to fetch updated group data after property update.");
      }
    } catch (error) {
      console.error("Error updating group properties:", error);
      alert("Failed to update group properties.");
    }
  };

  // --- Member Role Management (Co-Admin) ---
  const handlePromoteDemoteCoAdmin = async (memberId, isPromote) => {
    if (!group || !isAdmin) {
      alert("Only the Admin can manage Co-Admin roles.");
      return;
    }

    const memberName = membersInfo[memberId]?.username || "this user";
    const action = isPromote ? "promote" : "demote";
    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${memberName} ${isPromote ? "to Co-Admin" : "from Co-Admin"}?`
    );
    if (!confirmed) return;

    try {
      const groupDocRef = doc(db, "groups", group.id);
      if (isPromote) {
        await updateDoc(groupDocRef, {
          coAdmins: arrayUnion(memberId),
        });
        alert(`${memberName} has been promoted to Co-Admin.`);
      } else {
        await updateDoc(groupDocRef, {
          coAdmins: arrayRemove(memberId),
        });
        alert(`${memberName} has been demoted from Co-Admin.`);
      }
      const updatedSnap = await getDoc(groupDocRef);
      if (updatedSnap.exists()) {
        onGroupUpdate({ id: group.id, ...updatedSnap.data() });
      } else {
        console.error("Failed to fetch updated group data after role change.");
      }
      setShowPromoteDemoteModal(false);
      setSelectedUserForRoleChange(null);
    } catch (error) {
      console.error("Error updating co-admin role:", error);
      alert(`Failed to ${action} ${memberName}.`);
    }
  };

  // --- Admin Transfer ---
  const handleTransferAdminOwnership = async () => {
    if (!group || !isAdmin || !selectedUserForAdminTransfer) {
      alert("Invalid operation for admin transfer.");
      return;
    }

    const newAdminId = selectedUserForAdminTransfer.id;
    const newAdminName = selectedUserForAdminTransfer.username;

    if (newAdminId === currentUser.id) {
      alert("You are already the admin.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to transfer admin ownership to ${newAdminName}? You will become a regular member.`
    );
    if (!confirmed) return;

    try {
      const groupDocRef = doc(db, "groups", group.id);
      const updates = {
        admin: newAdminId,
        members: arrayUnion(currentUser.id),
        coAdmins: arrayRemove(newAdminId),
      };

      if (group.coAdmins && group.coAdmins.includes(currentUser.id)) {
        updates.coAdmins = arrayRemove(currentUser.id);
      }

      await updateDoc(groupDocRef, updates);
      await updateDoc(groupDocRef, {
        members: arrayUnion(newAdminId),
      });

      alert(`Admin ownership transferred to ${newAdminName}. You are now a regular member.`);
      onGroupUpdate(null);
      setShowTransferAdminModal(false);
      setSelectedUserForAdminTransfer(null);
      onClose();
    } catch (error) {
      console.error("Error transferring admin ownership:", error);
      alert("Failed to transfer admin ownership. Please try again.");
    }
  };


  // --- NEW FEATURES ---

  // 1. Group Rule Management
  const handleAddRule = async () => {
    if (!group || (!isAdmin && !isCoAdmin)) {
      alert("You are not authorized to add rules.");
      return;
    }
    if (!newRule.trim()) {
      alert("Rule cannot be empty.");
      return;
    }

    const updatedRules = [...(group.rules || []), newRule.trim()];
    try {
      const groupDocRef = doc(db, "groups", group.id);
      await updateDoc(groupDocRef, { rules: updatedRules });
      setRules(updatedRules);
      setNewRule('');
      onGroupUpdate({ ...group, rules: updatedRules });
      alert("Rule added successfully!");
    } catch (error) {
      console.error("Error adding rule:", error);
      alert("Failed to add rule.");
    }
  };

  const handleStartEditRule = (index) => {
    setEditingRuleIndex(index);
    setEditedRuleText(rules[index]);
  };

  const handleSaveEditRule = async (index) => {
    if (!group || (!isAdmin && !isCoAdmin)) {
      alert("You are not authorized to edit rules.");
      return;
    }
    if (!editedRuleText.trim()) {
      alert("Rule cannot be empty.");
      return;
    }

    const updatedRules = [...rules];
    updatedRules[index] = editedRuleText.trim();

    try {
      const groupDocRef = doc(db, "groups", group.id);
      await updateDoc(groupDocRef, { rules: updatedRules });
      setRules(updatedRules);
      setEditingRuleIndex(null);
      setEditedRuleText('');
      onGroupUpdate({ ...group, rules: updatedRules });
      alert("Rule updated successfully!");
    } catch (error) {
      console.error("Error updating rule:", error);
      alert("Failed to update rule.");
    }
  };

  const handleCancelEditRule = () => {
    setEditingRuleIndex(null);
    setEditedRuleText('');
  };

  const handleRemoveRule = async (index) => {
    if (!group || (!isAdmin && !isCoAdmin)) {
      alert("You are not authorized to remove rules.");
      return;
    }

    const updatedRules = (group.rules || []).filter((_, i) => i !== index);
    try {
      const groupDocRef = doc(db, "groups", group.id);
      await updateDoc(groupDocRef, { rules: updatedRules });
      setRules(updatedRules);
      onGroupUpdate({ ...group, rules: updatedRules });
      alert("Rule removed successfully!");
    } catch (error) {
      console.error("Error removing rule:", error);
      alert("Failed to remove rule.");
    }
  };

  // 2. Muting Members
  const handleMuteMember = async (memberId, durationInMinutes = 60) => {
    if (!group || (!isAdmin && !isCoAdmin)) {
      alert("You are not authorized to mute members.");
      return;
    }
    const member = membersInfo[memberId];
    const isTargetCoAdmin = group.coAdmins && group.coAdmins.includes(memberId);
    if (isCoAdmin && (isTargetCoAdmin || memberId === group.admin)) {
      alert("Co-admins cannot mute other co-admins or the main admin.");
      return;
    }

    try {
      const groupDocRef = doc(db, "groups", group.id);
      const mutedUntil = new Date(Date.now() + durationInMinutes * 60000).toISOString();
      const mutedMemberData = { id: memberId, mutedUntil: mutedUntil };
      
      await updateDoc(groupDocRef, {
        mutedMembers: arrayUnion(mutedMemberData),
      });
      alert(`${member.username} has been muted for ${durationInMinutes} minutes.`);
      onGroupUpdate({ ...group, mutedMembers: [...(group.mutedMembers || []), mutedMemberData] });
    } catch (error) {
      console.error("Error muting member:", error);
      alert("Failed to mute member.");
    }
  };

  const handleUnmuteMember = async (memberId) => {
    if (!group || (!isAdmin && !isCoAdmin)) {
      alert("You are not authorized to unmute members.");
      return;
    }

    try {
      const groupDocRef = doc(db, "groups", group.id);
      const mutedMemberData = (group.mutedMembers || []).find(m => m.id === memberId);

      if (mutedMemberData) {
        await updateDoc(groupDocRef, {
          mutedMembers: arrayRemove(mutedMemberData),
        });
        alert(`${membersInfo[memberId].username} has been unmuted.`);
        const newMutedList = (group.mutedMembers || []).filter(m => m.id !== memberId);
        onGroupUpdate({ ...group, mutedMembers: newMutedList });
      }
    } catch (error) {
      console.error("Error unmuting member:", error);
      alert("Failed to unmute member.");
    }
  };

  // 3. Pinning Messages
  const handlePinMessage = async (messageId) => {
    if (!group || (!isAdmin && !isCoAdmin)) {
      alert("You are not authorized to pin messages.");
      return;
    }
    
    try {
        const groupDocRef = doc(db, "groups", group.id);
        await updateDoc(groupDocRef, {
            pinnedMessageId: messageId,
        });
        alert("Message pinned successfully!");
        onGroupUpdate({ ...group, pinnedMessageId: messageId });
    } catch (error) {
        console.error("Error pinning message:", error);
        alert("Failed to pin message.");
    }
  };

  const handleUnpinMessage = async () => {
    if (!group || (!isAdmin && !isCoAdmin)) {
        alert("You are not authorized to unpin messages.");
        return;
    }
    try {
        const groupDocRef = doc(db, "groups", group.id);
        await updateDoc(groupDocRef, {
            pinnedMessageId: null,
        });
        alert("Message unpinned successfully!");
        onGroupUpdate({ ...group, pinnedMessageId: null });
    } catch (error) {
        console.error("Error unpinning message:", error);
        alert("Failed to unpin message.");
    }
  };

  // If the user is not an admin, we only show a "Rules" view.
  if (!isAdmin && !isCoAdmin) {
    return (
      <div className="admin-panel-overlay">
        <div className="admin-panel-content">
          <button className="admin-panel-close-btn" onClick={onClose}>
            X
          </button>
          <h2 className="admin-panel-title">Group Rules for {group.name}</h2>
          <p className="admin-panel-group-id">Group ID: {group.id}</p>

          <div className="admin-section group-rules-section">
            <h3 className="sub-title">Current Rules</h3>
            <ul className="rules-list">
              {(group.rules || []).map((rule, index) => (
                <li key={index} className="rule-item read-only">
                  <span>{rule}</span>
                </li>
              ))}
              {group.rules.length === 0 && <li className="no-rules">No rules have been set for this group.</li>}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  // This is the full admin/co-admin panel view
  return (
    <div className="admin-panel-overlay">
      <div className="admin-panel-content">
        <button className="admin-panel-close-btn" onClick={onClose}>
          X
        </button>
        <h2 className="admin-panel-title">
          {isAdmin ? "Admin Panel" : "Co-Admin Panel"} for {group.name}
        </h2>
        <p className="admin-panel-group-id">Group ID: {group.id}</p>

        {/* Group Information Section (Admin & Co-Admin) */}
        {(isAdmin || isCoAdmin) && (
          <div className="admin-section group-info-section">
            <h3>Group Information</h3>
            <div className="form-group">
              <label htmlFor="groupName">Group Name:</label>
              <input
                id="groupName"
                type="text"
                value={editedGroupName}
                onChange={(e) => setEditedGroupName(e.target.value)}
                className="admin-input"
                disabled={isCoAdmin}
              />
            </div>
            <div className="form-group">
              <label htmlFor="tagline">Tagline:</label>
              <input
                id="tagline"
                type="text"
                value={editedTagline}
                onChange={(e) => setEditedTagline(e.target.value)}
                className="admin-input"
              />
            </div>
            <button onClick={handleUpdateGroupProperties} className="admin-action-btn update-btn">
              Update Group Info
            </button>
          </div>
        )}
        
        {/* Group Rules Section (Admin & Co-Admin) */}
        {(isAdmin || isCoAdmin) && (
          <div className="admin-section group-rules-section">
            <h3>Group Rules</h3>
            <ul className="rules-list">
              {(group.rules || []).map((rule, index) => (
                <li key={index} className="rule-item">
                  {editingRuleIndex === index ? (
                    <>
                      <input
                        type="text"
                        value={editedRuleText}
                        onChange={(e) => setEditedRuleText(e.target.value)}
                        className="admin-input edit-rule-input"
                      />
                      <div className="rule-actions">
                        <button onClick={() => handleSaveEditRule(index)} className="admin-action-btn save-btn">
                          Save
                        </button>
                        <button onClick={handleCancelEditRule} className="admin-action-btn cancel-btn">
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span>{rule}</span>
                      <div className="rule-actions">
                        <button onClick={() => handleStartEditRule(index)} className="admin-action-btn edit-btn">
                          Edit
                        </button>
                        <button onClick={() => handleRemoveRule(index)} className="admin-action-btn remove-rule-btn">
                          Remove
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <div className="add-rule-form">
              <input
                type="text"
                value={newRule}
                onChange={(e) => setNewRule(e.target.value)}
                placeholder="Add new rule..."
                className="admin-input"
              />
              <button onClick={handleAddRule} className="admin-action-btn add-btn">
                Add Rule
              </button>
            </div>
          </div>
        )}

        {/* Member Management Section (Admin/Co-Admin) */}
        <div className="admin-section member-management-section">
          <h3>Member Management</h3>
          <ul className="member-list">
            {Object.values(membersInfo).map((member) => {
              const isMuted = group.mutedMembers && group.mutedMembers.some(
                m => m.id === member.id && new Date(m.mutedUntil) > new Date()
              );
              return (
                <li key={member.id} className="member-item">
                  <img src={member.avatar || "./avatar.png"} alt={member.username} className="member-avatar" />
                  <span className="member-username">
                    {member.username} {member.id === currentUser.id && "(You)"}
                    {member.id === group.admin && "(Admin)"}
                    {group.coAdmins && group.coAdmins.includes(member.id) && member.id !== group.admin && "(Co-Admin)"}
                    {isMuted && " (Muted)"}
                  </span>
                  {/* Actions for other members */}
                  {member.id !== currentUser.id && (
                    <div className="member-actions">
                      {/* Remove User (Admin or Co-Admin) */}
                      {(isAdmin || isCoAdmin) && (
                        !(isCoAdmin && member.id === group.admin) && (
                          <button
                            onClick={() => onRemoveUser(member)}
                            className="admin-action-btn remove-member-btn"
                            title="Remove User"
                          >
                            Remove
                          </button>
                        )
                      )}

                      {/* Mute/Unmute Member (Admin or Co-Admin) */}
                      {(isAdmin || isCoAdmin) && (
                        !(isCoAdmin && (member.id === group.admin || (group.coAdmins && group.coAdmins.includes(member.id)))) && (
                          isMuted ? (
                            <button
                              onClick={() => handleUnmuteMember(member.id)}
                              className="admin-action-btn unmute-btn"
                              title="Unmute User"
                            >
                              Unmute
                            </button>
                          ) : (
                            <button
                              onClick={() => handleMuteMember(member.id)}
                              className="admin-action-btn mute-btn"
                              title="Mute User"
                            >
                              Mute
                            </button>
                          )
                        )
                      )}

                      {/* Promote/Demote Co-Admin (Admin Only) */}
                      {isAdmin && member.id !== group.admin && (
                        group.coAdmins && group.coAdmins.includes(member.id) ? (
                          <button
                            onClick={() => {
                              setSelectedUserForRoleChange(member);
                              setShowPromoteDemoteModal(true);
                            }}
                            className="admin-action-btn demote-btn"
                            title="Demote from Co-Admin"
                          >
                            Demote Co-Admin
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setSelectedUserForRoleChange(member);
                              setShowPromoteDemoteModal(true);
                            }}
                            className="admin-action-btn promote-btn"
                            title="Promote to Co-Admin"
                          >
                            Promote Co-Admin
                          </button>
                        )
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Promote/Demote Co-Admin Confirmation Modal */}
          {showPromoteDemoteModal && selectedUserForRoleChange && isAdmin && (
            <div className="admin-modal-overlay">
              <div className="admin-modal-content">
                <h4>Confirm Role Change</h4>
                <p>
                  Are you sure you want to{" "}
                  {group.coAdmins && group.coAdmins.includes(selectedUserForRoleChange.id)
                    ? "demote"
                    : "promote"}{" "}
                  <span className="font-bold">{selectedUserForRoleChange.username}</span>{" "}
                  {group.coAdmins && group.coAdmins.includes(selectedUserForRoleChange.id)
                    ? "from Co-Admin"
                    : "to Co-Admin"}
                  ?
                </p>
                <div className="modal-actions">
                  <button
                    onClick={() =>
                      handlePromoteDemoteCoAdmin(
                        selectedUserForRoleChange.id,
                        !(group.coAdmins && group.coAdmins.includes(selectedUserForRoleChange.id))
                      )
                    }
                    className="admin-action-btn confirm-btn"
                  >
                    Confirm
                  </button>
                  <button
                    onClick={() => setShowPromoteDemoteModal(false)}
                    className="admin-action-btn cancel-btn"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Admin Specific Actions (Admin Only) */}
        {isAdmin && (
          <div className="admin-section admin-actions-section">
            <h3>Admin Actions</h3>
            {/* Transfer Admin Ownership */}
            <button
              onClick={() => setShowTransferAdminModal(true)}
              className="admin-action-btn transfer-admin-btn"
              disabled={getSortedMembersForAdminPanel().length === 0}
              title={getSortedMembersForAdminPanel().length === 0 ? "No other members to transfer to" : "Transfer Group Admin ownership"}
            >
              Transfer Admin Ownership
            </button>

            {/* Transfer Admin Ownership Modal */}
            {showTransferAdminModal && isAdmin && (
              <div className="admin-modal-overlay">
                <div className="admin-modal-content">
                  <h4>Transfer Admin Ownership</h4>
                  <p>Select a member to transfer admin ownership to:</p>
                  <select
                    className="admin-input"
                    onChange={(e) => {
                      const selectedMember = membersInfo[e.target.value];
                      setSelectedUserForAdminTransfer(selectedMember);
                    }}
                    value={selectedUserForAdminTransfer?.id || ""}
                  >
                    <option value="" disabled>Select User</option>
                    {getSortedMembersForAdminPanel().map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.username}
                        {group.coAdmins && group.coAdmins.includes(member.id) && " (Co-Admin)"}
                      </option>
                    ))}
                  </select>
                  <div className="modal-actions">
                    <button
                      onClick={handleTransferAdminOwnership}
                      className="admin-action-btn confirm-btn"
                      disabled={!selectedUserForAdminTransfer}
                    >
                      Confirm Transfer
                    </button>
                    <button
                      onClick={() => {
                        setShowTransferAdminModal(false);
                        setSelectedUserForAdminTransfer(null);
                      }}
                      className="admin-action-btn cancel-btn"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Delete Group (Admin Only) */}
            <button
              onClick={onDeleteGroup}
              className="admin-action-btn delete-group-btn"
            >
              Delete Group
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default GroupAdminPanel;