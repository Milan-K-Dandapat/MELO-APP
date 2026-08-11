import React from "react";

const Splash = () => {
  return (
    <div className="splash-container">
      <div className="splash-content">
        <img src="/melo avatar.png" alt="Melo" className="splash-logo" />
        <div className="loader-bar"></div>
      </div>
      <style>{`
        .splash-container {
          height: 100vh;
          width: 100vw;
          background: #000;
          display: flex;
          justify-content: center;
          align-items: center;
          position: fixed;
          z-index: 10000;
        }
        .splash-logo {
          width: 100px;
          filter: drop-shadow(0 0 15px #6d28d9);
          animation: scaleUp 1s ease-out forwards;
        }
        .loader-bar {
          width: 100px;
          height: 3px;
          background: #222;
          margin-top: 20px;
          position: relative;
          overflow: hidden;
          border-radius: 10px;
        }
        .loader-bar::after {
          content: '';
          position: absolute;
          width: 50%;
          height: 100%;
          background: #6d28d9;
          animation: slide 1.5s infinite linear;
        }
        @keyframes scaleUp {
          from { transform: scale(0.8); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        @keyframes slide {
          from { left: -50%; }
          to { left: 100%; }
        }
      `}</style>
    </div>
  );
};

export default Splash;