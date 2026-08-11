import React, { useState, useEffect } from "react";
import "./login.css";
import { toast } from "react-toastify";
import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendEmailVerification,
    sendPasswordResetEmail,
    signOut,
    signInWithPopup,
    GoogleAuthProvider,
    GithubAuthProvider, // <-- NEW: Import GitHub Provider
} from "firebase/auth";
import { auth, db } from "../../lib/firebase";
import {
    doc,
    setDoc,
    collection,
    query,
    where,
    getDocs,
    updateDoc,
    arrayUnion,
    serverTimestamp,
} from "firebase/firestore";
import upload from "../../lib/upload";
import { useNavigate } from "react-router-dom";

// Define the UID of your official team user.
// IMPORTANT: Replace 'YOUR_OFFICIAL_TEAM_USER_UID' with the actual UID of your official account.
const OFFICIAL_USER_UID = "Ecuxe0G9PKfsDlJ80bzodkeA5n92"; // <--- Ensure this is correct!

const Login = () => {
    const [avatar, setAvatar] = useState({
        file: null,
        url: "",
    });

    const [loading, setLoading] = useState(false);
    const [showSignup, setShowSignup] = useState(false);
    const [showOtpVerification, setShowOtpVerification] = useState(false);
    const [registeredEmail, setRegisteredEmail] = useState("");
    const [showForgotPassword, setShowForgotPassword] = useState(false);

    const navigate = useNavigate();

    // The primary useEffect to handle authentication state changes and redirection
    useEffect(() => {
        const unsubscribe = auth.onAuthStateChanged(async (user) => {
            if (user) {
                try {
                    // Attempt to reload user to get the latest email verification status
                    await user.reload();
                } catch (error) {
                    console.error("Error reloading user in Login.jsx useEffect:", error);
                    // Handle error, e.g., if user token is invalid, sign them out
                    if (error.code === 'auth/invalid-user-token' || error.code === 'auth/user-disabled') {
                        await signOut(auth);
                        toast.error("Your session has expired or account disabled. Please sign in again.");
                    }
                }

                if (user.emailVerified) {
                    toast.success("Email verified! Redirecting to home.", { autoClose: 3000 });
                    navigate("/");
                    setShowOtpVerification(false);
                    setShowSignup(false);
                    setShowForgotPassword(false);
                    setRegisteredEmail("");
                } else {
                    setRegisteredEmail(user.email);
                    setShowOtpVerification(true);
                    setShowSignup(false);
                    setShowForgotPassword(false);
                }
            } else {
                // User is signed out, reset UI states
                setShowOtpVerification(false);
                setShowSignup(false);
                setShowForgotPassword(false);
                setRegisteredEmail("");
            }
            setLoading(false); // Ensure loading is off after auth state is determined
        });

        return () => unsubscribe(); // Cleanup the listener on component unmount
    }, [navigate]); // navigate is a dependency because it's used inside useEffect

    const handleAvatar = (e) => {
        if (e.target.files[0]) {
            setAvatar({
                file: e.target.files[0],
                url: URL.createObjectURL(e.target.files[0]),
            });
        }
    };

    const handleRegister = async (e) => {
        e.preventDefault();
        setLoading(true);
        const formData = new FormData(e.target);
        const { username, email, password } = Object.fromEntries(formData);

        if (!username || !email || !password) {
            toast.error("Please fill in all fields.");
            setLoading(false);
            return;
        }

        // Add a check for avatar file before attempting upload for signup
        if (showSignup && !showOtpVerification && !avatar.file) {
            toast.error("Please upload a profile image.");
            setLoading(false);
            return;
        }

        try {
            // Check username availability in Firestore before creating user
            const usersRef = collection(db, "users");
            const q = query(usersRef, where("username", "==", username));
            const querySnapshot = await getDocs(q);

            if (!querySnapshot.empty) {
                toast.error("That username is already taken. Please choose another.");
                setLoading(false);
                return;
            }

            // 1. Create Firebase Auth User
            const res = await createUserWithEmailAndPassword(auth, email, password);
            const user = res.user;

            // 2. Send Email Verification
            await sendEmailVerification(user);
            toast.info("A verification email has been sent. Please verify your email to complete registration.");

            setRegisteredEmail(email);

            // 3. Upload avatar image IF a file was selected, otherwise use a default URL
            const imgUrl = avatar.file ? await upload(avatar.file) : "./avatar.png";

            // 4. Create User Document in Firestore
            await setDoc(doc(db, "users", user.uid), {
                username,
                email,
                avatar: imgUrl,
                id: user.uid,
                blocked: [],
                bio: "",
                isAdmin: false,
                status: null,
                emailVerified: false, // This will be updated to true by Firebase after verification click
            });

            // 5. Create User Chats Document in Firestore (empty initially)
            await setDoc(doc(db, "userchats", user.uid), {
                chats: [],
            });

            // --- NEW FEATURE: Automatically create a chat with the official team user ---
            // Only proceed if OFFICIAL_USER_UID is defined and the new user is not the official user
            if (OFFICIAL_USER_UID && user.uid !== OFFICIAL_USER_UID) {
                // Get official user's data to display in the chat list (optional, for display info)
                const officialUserDocQuery = await getDocs(query(usersRef, where("id", "==", OFFICIAL_USER_UID)));

                if (!officialUserDocQuery.empty) {
                    // const officialUserData = officialUserDocQuery.docs[0].data(); // Not directly used in this snippet

                    // Create a new chat document in the 'chats' collection with a new auto-generated ID
                    const newChatRef = doc(collection(db, "chats"));
                    await setDoc(newChatRef, {
                        createdAt: serverTimestamp(),
                        messages: [],
                        // IMPORTANT: Add the participants array for security rules
                        participants: [user.uid, OFFICIAL_USER_UID]
                    });

                    // Add this chat to the NEW user's userchats using arrayUnion
                    await updateDoc(doc(db, "userchats", user.uid), {
                        chats: arrayUnion({
                            chatId: newChatRef.id,
                            receiverId: OFFICIAL_USER_UID, // The new user sees the official account as the receiver
                            lastMessage: "",
                            updatedAt: Date.now(),
                            isSeen: true, // New user sees it as seen initially
                        }),
                    });

                    // Add this chat to the OFFICIAL user's userchats
                    // Using setDoc with merge: true for robustness
                    await setDoc(doc(db, "userchats", OFFICIAL_USER_UID), {
                        chats: arrayUnion({
                            chatId: newChatRef.id,
                            receiverId: user.uid, // The official user sees the new user as the receiver
                            lastMessage: "",
                            updatedAt: Date.now(),
                            isSeen: false, // Official user sees it as unread (new chat)
                        }),
                    }, { merge: true }); // <-- Changed to setDoc with merge: true

                    toast.success("Welcome! A chat with our team has been added to your list.", { autoClose: 5000 });
                } else {
                    console.warn("Official team user not found in Firestore. Skipping automatic chat creation.");
                }
            } else if (user.uid === OFFICIAL_USER_UID) {
                console.log("Registered user is the official user. Skipping chat creation with self.");
            }
            // --- END NEW FEATURE ---

            // Transition UI to show OTP verification
            setShowSignup(false);
            setShowOtpVerification(true);
            toast.success("Registration successful! Please verify your email.");

        } catch (err) {
            console.error("Registration error:", err);

            let errorMessage = "An unknown error occurred during registration.";
            if (err.code === "auth/email-already-in-use") {
                errorMessage = "That email address is already in use. Please sign in or use 'Forgot Password'.";
                setShowSignup(false); // Go back to the sign-in form
                setShowOtpVerification(false);
                setShowForgotPassword(false);
            } else if (err.code === "auth/invalid-email") {
                errorMessage = "The email address is not valid.";
            } else if (err.code === "auth/weak-password") {
                errorMessage = "Password should be at least 6 characters.";
            } else if (err.message && err.message.includes("upload")) {
                errorMessage = "Failed to upload profile picture. Please try again.";
            } else if (err.message.includes("network-request-failed")) {
                errorMessage = "Network error. Please check your internet connection.";
            } else if (err.code === "auth/too-many-requests") {
                errorMessage = "Too many requests to send verification email. Please try again later.";
            } else if (err.code === "auth/operation-not-allowed") {
                errorMessage = "Email/password accounts are not enabled. Please check Firebase settings.";
            }

            toast.error(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoading(true);
        const formData = new FormData(e.target);
        const { email, password } = Object.fromEntries(formData);

        if (!email || !password) {
            toast.error("Please enter both email and password.");
            setLoading(false);
            return;
        }

        try {
            const res = await signInWithEmailAndPassword(auth, email, password);
            const user = res.user;

            await user.reload(); // Reload user to get latest verification status

            if (user.emailVerified) {
                toast.success("Login successful! Redirecting to home.", { autoClose: 3000 });
                navigate("/");
                setShowOtpVerification(false);
                setShowSignup(false);
                setShowForgotPassword(false);
            } else {
                toast.info("Please verify your email address to complete login.");
                setRegisteredEmail(user.email);
                setShowOtpVerification(true);
                setShowSignup(false);
                setShowForgotPassword(false);
            }
        } catch (err) {
            console.error("Login error:", err);

            let errorMessage = "Authentication failed. Please check your credentials.";
            if (
                err.code === "auth/user-not-found" ||
                err.code === "auth/wrong-password" ||
                err.code === "auth/invalid-credential"
            ) {
                errorMessage = "Invalid email or password.";
            } else if (err.code === "auth/invalid-email") {
                errorMessage = "Invalid email format.";
            } else if (err.code === "auth/too-many-requests") {
                errorMessage =
                    "Access to this account has been temporarily disabled due to many failed login attempts. Please try again later.";
            } else if (err.code === "auth/network-request-failed") {
                errorMessage = "Network error. Please check your internet connection.";
            } else if (err.code === "auth/user-disabled") {
                errorMessage = "This account has been disabled.";
            }

            toast.error(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    // --- START: NEW FUNCTION FOR GOOGLE LOGIN ---
    const handleGoogleSignIn = async () => {
        setLoading(true);
        const provider = new GoogleAuthProvider();
        try {
            const result = await signInWithPopup(auth, provider);
            const user = result.user;

            // Check if user already exists in Firestore
            const userDocRef = doc(db, "users", user.uid);
            const docSnap = await getDocs(query(collection(db, "users"), where("id", "==", user.uid)));

            if (docSnap.empty) {
                // If this is a new user signing in with Google
                const newUsername = user.displayName || user.email.split('@')[0];
                const usersRef = collection(db, "users");
                const q = query(usersRef, where("username", "==", newUsername));
                const querySnapshot = await getDocs(q);
                let finalUsername = newUsername;

                if (!querySnapshot.empty) {
                    // If the generated username exists, append a unique ID
                    finalUsername = `${newUsername}${Math.floor(Math.random() * 1000)}`;
                }

                // Create a new user document in Firestore
                await setDoc(userDocRef, {
                    username: finalUsername,
                    email: user.email,
                    avatar: user.photoURL || "./avatar.png",
                    id: user.uid,
                    blocked: [],
                    bio: "",
                    isAdmin: false,
                    status: null,
                    emailVerified: true, // Google accounts are considered verified
                });

                // Create a user chats document for the new user
                await setDoc(doc(db, "userchats", user.uid), {
                    chats: [],
                });

                // Optionally, add the automatic chat with the official user
                if (OFFICIAL_USER_UID && user.uid !== OFFICIAL_USER_UID) {
                    const officialUserDocQuery = await getDocs(query(usersRef, where("id", "==", OFFICIAL_USER_UID)));
                    if (!officialUserDocQuery.empty) {
                        const newChatRef = doc(collection(db, "chats"));
                        await setDoc(newChatRef, {
                            createdAt: serverTimestamp(),
                            messages: [],
                            participants: [user.uid, OFFICIAL_USER_UID]
                        });
                        await updateDoc(doc(db, "userchats", user.uid), {
                            chats: arrayUnion({
                                chatId: newChatRef.id,
                                receiverId: OFFICIAL_USER_UID,
                                lastMessage: "",
                                updatedAt: Date.now(),
                                isSeen: true,
                            }),
                        });
                        await setDoc(doc(db, "userchats", OFFICIAL_USER_UID), {
                            chats: arrayUnion({
                                chatId: newChatRef.id,
                                receiverId: user.uid,
                                lastMessage: "",
                                updatedAt: Date.now(),
                                isSeen: false,
                            }),
                        }, { merge: true });
                    }
                }
            } else {
                // User document already exists, just log them in
                // You might want to update some fields like last login time here
                console.log("User already exists in Firestore. Logging them in.");
            }

            toast.success("Google sign-in successful! Redirecting to home.", { autoClose: 3000 });
            navigate("/");

        } catch (error) {
            console.error("Google sign-in error:", error);
            let errorMessage = "Google sign-in failed. Please try again.";
            if (error.code === "auth/account-exists-with-different-credential") {
                errorMessage = "An account with the same email already exists using a different sign-in method. Please sign in using your existing method.";
            } else if (error.code === "auth/popup-closed-by-user") {
                // User closed the pop-up, no need to show an error toast
                errorMessage = null;
            }
            if (errorMessage) {
                toast.error(errorMessage);
            }
        } finally {
            setLoading(false);
        }
    };
    // --- END: NEW FUNCTION FOR GOOGLE LOGIN ---

    // --- START: NEW FUNCTION FOR GITHUB LOGIN ---
    const handleGitHubSignIn = async () => {
        setLoading(true);
        const provider = new GithubAuthProvider();
        try {
            const result = await signInWithPopup(auth, provider);
            const user = result.user;

            // Check if user already exists in Firestore
            const userDocRef = doc(db, "users", user.uid);
            const docSnap = await getDocs(query(collection(db, "users"), where("id", "==", user.uid)));

            if (docSnap.empty) {
                // If this is a new user signing in with GitHub
                const newUsername = user.displayName || user.email.split('@')[0];
                const usersRef = collection(db, "users");
                const q = query(usersRef, where("username", "==", newUsername));
                const querySnapshot = await getDocs(q);
                let finalUsername = newUsername;

                if (!querySnapshot.empty) {
                    // If the generated username exists, append a unique ID
                    finalUsername = `${newUsername}${Math.floor(Math.random() * 100000)}`;
                }

                // Create a new user document in Firestore
                await setDoc(userDocRef, {
                    username: finalUsername,
                    email: user.email,
                    avatar: user.photoURL || "./avatar.png",
                    id: user.uid,
                    blocked: [],
                    bio: "",
                    isAdmin: false,
                    status: null,
                    emailVerified: true, // GitHub accounts are considered verified
                });

                // Create a user chats document for the new user
                await setDoc(doc(db, "userchats", user.uid), {
                    chats: [],
                });

                // Optionally, add the automatic chat with the official user
                if (OFFICIAL_USER_UID && user.uid !== OFFICIAL_USER_UID) {
                    const officialUserDocQuery = await getDocs(query(usersRef, where("id", "==", OFFICIAL_USER_UID)));
                    if (!officialUserDocQuery.empty) {
                        const newChatRef = doc(collection(db, "chats"));
                        await setDoc(newChatRef, {
                            createdAt: serverTimestamp(),
                            messages: [],
                            participants: [user.uid, OFFICIAL_USER_UID]
                        });
                        await updateDoc(doc(db, "userchats", user.uid), {
                            chats: arrayUnion({
                                chatId: newChatRef.id,
                                receiverId: OFFICIAL_USER_UID,
                                lastMessage: "",
                                updatedAt: Date.now(),
                                isSeen: true,
                            }),
                        });
                        await setDoc(doc(db, "userchats", OFFICIAL_USER_UID), {
                            chats: arrayUnion({
                                chatId: newChatRef.id,
                                receiverId: user.uid,
                                lastMessage: "",
                                updatedAt: Date.now(),
                                isSeen: false,
                            }),
                        }, { merge: true });
                    }
                }
            } else {
                console.log("User already exists in Firestore. Logging them in.");
            }

            toast.success("GitHub sign-in successful! Redirecting to home.", { autoClose: 3000 });
            navigate("/");

        } catch (error) {
            console.error("GitHub sign-in error:", error);
            let errorMessage = "GitHub sign-in failed. Please try again.";
            if (error.code === "auth/account-exists-with-different-credential") {
                errorMessage = "An account with the same email already exists using a different sign-in method. Please sign in using your existing method.";
            } else if (error.code === "auth/popup-closed-by-user") {
                errorMessage = null; // Don't show an error if the user closes the pop-up
            }
            if (errorMessage) {
                toast.error(errorMessage);
            }
        } finally {
            setLoading(false);
        }
    };
    // --- END: NEW FUNCTION FOR GITHUB LOGIN ---

    const handleForgotPassword = async (e) => {
        e.preventDefault();
        setLoading(true);
        const formData = new FormData(e.target);
        const { email } = Object.fromEntries(formData);

        if (!email) {
            toast.error("Please enter your email address.");
            setLoading(false);
            return;
        }

        try {
            await sendPasswordResetEmail(auth, email);
            toast.success("Password reset email sent! Check your inbox.");
            setShowForgotPassword(false);
        } catch (err) {
            console.error("Forgot password error:", err);
            let errorMessage = "Failed to send password reset email.";
            if (err.code === "auth/user-not-found") {
                errorMessage = "No user found with that email address.";
            } else if (err.code === "auth/invalid-email") {
                errorMessage = "Invalid email address format.";
            } else if (err.code === "auth/missing-email") {
                errorMessage = "Please provide an email address.";
            } else if (err.code === "auth/network-request-failed") {
                errorMessage = "Network error. Please check your internet connection.";
            }
            toast.error(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    const resendVerificationEmail = async () => {
        setLoading(true);
        try {
            const user = auth.currentUser;
            if (user) {
                await user.reload(); // Reload user to check latest status before resending
                if (user.emailVerified) {
                    toast.info("Your email is already verified! You can now log in.");
                    setLoading(false);
                    setShowOtpVerification(false);
                    setShowSignup(false);
                    setShowForgotPassword(false);
                    return;
                }
                await sendEmailVerification(user);
                toast.success("Verification email resent! Please check your inbox.");
            } else {
                toast.error("No active session found. Please sign in again to resend verification.");
                // Ensure UI state is reset if no user is found
                setShowOtpVerification(false);
                setShowSignup(false);
                setShowForgotPassword(false);
            }
        } catch (err) {
            console.error("Error resending email:", err);
            let errorMessage = "Failed to resend verification email. Please try again later.";
            if (err.code === "auth/too-many-requests") {
                errorMessage = "Too many requests. Please try again later.";
            } else if (err.code === "auth/network-request-failed") {
                errorMessage = "Network error. Please check your internet connection.";
            } else if (err.code === "auth/invalid-user-token" || err.code === "auth/user-disabled") {
                errorMessage = "Your session has expired or account disabled. Please sign in again.";
                await signOut(auth); // Sign out if session is invalid
                setShowOtpVerification(false);
                setShowSignup(false);
                setShowForgotPassword(false);
            }
            toast.error(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login">
            <div className="mobile-toggle">
                <button onClick={() => {
                    setShowSignup(false);
                    setShowOtpVerification(false);
                    setShowForgotPassword(false);
                }}
                    className={!showSignup && !showOtpVerification && !showForgotPassword ? "active" : ""}
                >
                    Sign In
                </button>
                <button onClick={() => {
                    setShowSignup(true);
                    setShowOtpVerification(false);
                    setShowForgotPassword(false);
                }}
                    className={showSignup && !showOtpVerification ? "active" : ""}
                >
                    Sign Up
                </button>
            </div>

            <div className={`item login-form ${showSignup || showOtpVerification || showForgotPassword ? "hide-on-mobile" : ""}`}>
                <h2>Welcome back</h2>
                <form onSubmit={handleLogin}>
                    <input type="text" placeholder="Email" name="email" />
                    <input type="password" placeholder="Password" name="password" />
                    <button disabled={loading}>{loading ? "Loading" : "Sign In"}</button>
                </form>
                
                <div className="social-login-container">
                    <button
                        onClick={handleGoogleSignIn}
                        disabled={loading}
                        className="social-icon-btn google"
                    >
                        <img src="./google.png" alt="Google" />
                    </button>
                    <button
                        onClick={handleGitHubSignIn}
                        disabled={loading}
                        className="social-icon-btn github"
                    >
                        <img src="./github.png" alt="GitHub" style={{ width: '45px', height: '45px' }} />
                    </button>
                </div>

                <p className="forgot-password-link" onClick={() => {
                    setShowForgotPassword(true);
                    setShowSignup(false);
                    setShowOtpVerification(false);
                }}>
                    Forgot Password?
                </p>
            </div>

            {showForgotPassword && (
                <div className="item forgot-password-section">
                    <h2>Reset Password</h2>
                    <form onSubmit={handleForgotPassword}>
                        <p>Enter your email to receive a password reset link.</p>
                        <input type="email" placeholder="Your Email" name="email" required />
                        <button type="submit" disabled={loading}>
                            {loading ? "Sending..." : "Send Reset Link"}
                        </button>
                        <button type="button" className="back-to-login-btn" onClick={() => {
                            setShowForgotPassword(false);
                        }}>
                            Back to Login
                        </button>
                    </form>
                </div>
            )}

            <div className="separator"></div>

            <div className={`item signup-form ${!showSignup && !showOtpVerification ? "hide-on-mobile" : ""}`}>
                {!showOtpVerification ? (
                    <>
                        <h2>Create an Account</h2>
                        <form onSubmit={handleRegister}>
                            <label htmlFor="file">
                                <img src={avatar.url || "./avatar.png"} alt="Avatar" />
                                Upload an image
                            </label>
                            <input
                                type="file"
                                id="file"
                                style={{ display: "none" }}
                                onChange={handleAvatar}
                                accept="image/*"
                            />
                            <input type="text" placeholder="Username" name="username" />
                            <input type="text" placeholder="Email" name="email" />
                            <input type="password" placeholder="Password" name="password" />
                            <button disabled={loading}>{loading ? "Loading" : "Sign Up"}</button>
                        </form>
                        
                        <div className="social-login-container">
                            <button
                                onClick={handleGoogleSignIn}
                                disabled={loading}
                                className="social-icon-btn google"
                            >
                                <img src="./google.png" alt="Google" />
                            </button>
                            <button
                                onClick={handleGitHubSignIn}
                                disabled={loading}
                                className="social-icon-btn github"
                            >
                                <img src="./github.png" alt="GitHub" style={{ width: '45px', height: '45px' }} />
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="otp-verification-section">
                        <h2>Verify Your Email</h2>
                        <p>
                            An email verification link has been sent to{" "}
                            <strong>{registeredEmail}</strong>.
                        </p>
                        <p>Please check your inbox (and spam folder) and click the link to verify your account.</p>
                        <button onClick={resendVerificationEmail} disabled={loading}>
                            {loading ? "Resending..." : "Resend Verification Email"}
                        </button>
                        <p className="note">
                            Once verified, you can sign in using your credentials.
                        </p>
                        <button
                            type="button"
                            className="back-to-login-btn"
                            onClick={async () => {
                                setLoading(true);
                                try {
                                    await signOut(auth);
                                    toast.info("You have been logged out.");
                                } catch (error) {
                                    console.error("Error signing out:", error);
                                    toast.error("Failed to log out. Please try again.");
                                } finally {
                                    setShowOtpVerification(false);
                                    setShowSignup(false);
                                    setShowForgotPassword(false);
                                    setLoading(false);
                                }
                            }}
                        >
                            Back to Login
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Login;