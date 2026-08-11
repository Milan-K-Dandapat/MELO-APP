import { useEffect, useState } from "react";
import Chat from "./components/chat/Chat";
import Detail from "./components/detail/Detail";
import List from "./components/list/List";
import Login from "./components/login/Login";
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Notification from "./components/notification/Notification";
import { useUserStore, initializeAuthListener } from "./lib/userStore";
import { useChatStore } from "./lib/chatStore";
import GroupChatV2 from "./components/list/userInfo/GroupChatV2";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import CallPage from "./components/chat/CallPage";
import { auth } from "./lib/firebase";
import AddUser from "./components/list/chatList/addUser/addUser";
import JoinGroupPage from "./components/list/userInfo/JoinGroupPage";
import Splash from "./components/login/Splash"; // Added Splash Import

const App = () => {
  const { currentUser, isLoading } = useUserStore();
  const { chatId } = useChatStore();
  const [showChatList, setShowChatList] = useState(true);
  const [showDetail, setShowDetail] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showSplash, setShowSplash] = useState(true); // Added Splash State

  useEffect(() => {
    initializeAuthListener();
  }, []);

  // Timer to hide splash screen after 2.5 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (isMobile && chatId) {
      setShowChatList(false);
    }
  }, [chatId, isMobile]);

  const firebaseUser = auth.currentUser;
  const isAuthUserVerified = firebaseUser ? firebaseUser.emailVerified : false;
  const isReadyAndAuthenticated = !isLoading && firebaseUser && isAuthUserVerified && currentUser;

  useEffect(() => {
    console.log("--- App.jsx Render Cycle ---");
    console.log("isLoading (userStore):", isLoading);
    console.log("firebaseUser (auth.currentUser):", firebaseUser);
    console.log("isAuthUserVerified:", isAuthUserVerified);
    console.log("currentUser (from userStore):", currentUser);
    console.log("isReadyAndAuthenticated:", isReadyAndAuthenticated);
    console.log("----------------------------");
  }, [isLoading, firebaseUser, isAuthUserVerified, currentUser, isReadyAndAuthenticated]);

  // Combined Splash and Loading check
  if (showSplash || isLoading) {
    return (
      <>
        {showSplash ? <Splash /> : (
          <div className="loading-screen">
            <div className="spinner">
              <div></div><div></div><div></div><div></div>
            </div>
            <Notification />
          </div>
        )}
      </>
    );
  }

  return (
    <Router>
      <Routes>
        <Route
          path="/chat"
          element={
            <>
              {isReadyAndAuthenticated ? (
                <div className="container">
                  <div className="main-wrapper">
                    {(!isMobile || showChatList) && <List />}
                    {chatId && (!isMobile || !showChatList) && (
                      <Chat setShowDetail={setShowDetail} setShowChatList={setShowChatList} />
                    )}
                    {chatId && showDetail && <Detail />}
                  </div>
                </div>
              ) : (
                <Navigate to="/" />
              )}
            </>
          }
        />
        <Route
          path="/"
          element={
            isReadyAndAuthenticated ? <Navigate to="/chat" /> : <Login />
          }
        />
        <Route
          path="/group"
          element={isReadyAndAuthenticated ? <GroupChatV2 /> : <Navigate to="/" />}
        />

        <Route
          path="/join-group/:shortId"
          element={isReadyAndAuthenticated ? <JoinGroupPage /> : <Navigate to="/" />}
        />
        <Route
          path="/group/:groupId?" // ADDED ':groupId?' to make it optional
          element={isReadyAndAuthenticated ? <GroupChatV2 /> : <Navigate to="/" />}
        />

        <Route
          path="/call/:callId"
          element={<CallPage />}
        />
      </Routes>

      {showAddUserModal && (
        <div className="modal-overlay">
          <AddUser onClose={() => setShowAddUserModal(false)} />
        </div>
      )}

      <ToastContainer
        position="bottom-right"
        autoClose={5000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="dark"
      />
    </Router>
  );
};

export default App;