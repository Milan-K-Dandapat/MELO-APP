// src/components/notification/Notification.jsx
import React from 'react';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css'; // <-- THIS IS THE KEY CSS IMPORT

const Notification = () => {
  return (
    <div>
      <ToastContainer
        position="bottom-right" // You can customize this
        autoClose={3000}       // Toasts disappear after 3 seconds
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="dark"           // Matches your app's dark theme
      />
    </div>
  );
};

export default Notification;