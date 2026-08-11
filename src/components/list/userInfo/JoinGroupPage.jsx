import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useUserStore } from '../../../lib/userStore'; // Adjust path as needed
import { db } from '../../../lib/firebase'; // Adjust path as needed
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  setDoc,
  arrayUnion,
} from 'firebase/firestore';

// You can create a simple CSS file for this page
import './joingrouppage.css'; 

const JoinGroupPage = () => {
  const { shortId } = useParams();
  const navigate = useNavigate();
  const { currentUser, isLoading } = useUserStore();
  const [status, setStatus] = useState('Checking invite link...');

  useEffect(() => {
    if (isLoading) {
      setStatus('Authenticating user...');
      return;
    }

    if (!currentUser) {
      alert("Please log in or sign up to join a group.");
      navigate('/'); // Redirect to your login/home page
      return;
    }

    if (!shortId) {
        setStatus('Invalid invite link.');
        return;
    }

    const joinGroupByLink = async () => {
      setStatus('Finding group...');
      try {
        const groupsRef = collection(db, "groups");
        const q = query(groupsRef, where("shortId", "==", shortId));
        const groupSnap = await getDocs(q);

        if (groupSnap.empty) {
          setStatus('Group not found. The invite link may be invalid or expired.');
          return;
        }

        const groupDoc = groupSnap.docs[0];
        const groupData = groupDoc.data();
        const groupId = groupDoc.id;

        if (groupData.members.includes(currentUser.id)) {
          setStatus('You are already a member! Redirecting...');
         setTimeout(() => navigate(`/group/${groupId}`), 2000); 
          return;
        }

        // Add user to the group's members list
        const groupDocRef = doc(db, "groups", groupDoc.id);
        await updateDoc(groupDocRef, { members: arrayUnion(currentUser.id) });

        // Add group to the user's list
        const userGroupDocRef = doc(db, "userGroups", currentUser.id);
        await setDoc(userGroupDocRef, { groupIds: arrayUnion(groupDoc.id) }, { merge: true });

        setStatus(`Successfully joined "${groupData.name}"! Redirecting...`);
        setTimeout(() => navigate(`/group/${groupId}`), 2000);

      } catch (err) {
        console.error("Error joining group via link:", err);
        setStatus('Failed to join group due to an error. Please try again.');
      }
    };

    joinGroupByLink();
  }, [shortId, currentUser, isLoading, navigate]);

  return (
    <div className="join-group-container">
      <div className="spinner">
          {/* You can reuse your existing spinner style */}
          <div></div><div></div><div></div><div></div>
      </div>
      <h2>{status}</h2>
    </div>
  );
};

export default JoinGroupPage;