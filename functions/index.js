// functions/index.js
const functions = require("firebase-functions");
const admin = require("firebase-admin");
const sgMail = require("@sendgrid/mail");
const Filter = require('bad-words'); // --- NEW --- Add the profanity filter

admin.initializeApp();

const db = admin.firestore();

// Set SendGrid API key and sender email from Firebase functions config
const SENDGRID_API_KEY = functions.config().sendgrid.api_key;
const SENDER_EMAIL = functions.config().sendgrid.sender_email;

sgMail.setApiKey(SENDGRID_API_KEY);

const filter = new Filter(); // --- NEW --- Initialize the filter

// --- Send OTP Email Cloud Function --- (Your existing code, unchanged)
exports.sendOtpEmail = functions.https.onCall(async (data, context) => {
  const { email } = data;

  if (!email) {
    throw new functions.https.HttpsError("invalid-argument", "Email is required.");
  }

  // Generate a 6-digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const expiryTime = Date.now() + 5 * 60 * 1000; // OTP valid for 5 minutes

  try {
    // Store OTP in Firestore
    await db.collection("otps").doc(email).set({
      otp: otp,
      expiry: expiryTime,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    const msg = {
      to: email,
      from: SENDER_EMAIL, // Your verified sender email
      subject: "Your OTP for Account Verification",
      html: `<p>Your One-Time Password (OTP) is: <strong>${otp}</strong></p><p>This is valid for 5 minutes.</p>`,
    };

    await sgMail.send(msg);

    return { success: true, message: "OTP sent successfully!" };
  } catch (error) {
    console.error("Error sending OTP email:", error);
    throw new functions.https.HttpsError("internal", "Failed to send OTP email.", error.message);
  }
});

// --- Verify OTP Cloud Function --- (Your existing code, unchanged)
exports.verifyOtp = functions.https.onCall(async (data, context) => {
  const { email, userOtp } = data;

  if (!email || !userOtp) {
    throw new functions.https.HttpsError("invalid-argument", "Email and OTP are required.");
  }

  try {
    const otpDoc = await db.collection("otps").doc(email).get();

    if (!otpDoc.exists) {
      throw new functions.https.HttpsError("not-found", "OTP not found or expired.");
    }

    const storedData = otpDoc.data();
    if (Date.now() > storedData.expiry) {
      await db.collection("otps").doc(email).delete();
      throw new functions.https.HttpsError("expired", "OTP has expired.");
    }

    if (storedData.otp !== userOtp) {
      throw new functions.https.HttpsError("unauthenticated", "Invalid OTP.");
    }

    await db.collection("otps").doc(email).delete();

    return { success: true, message: "OTP verified successfully!" };
  } catch (error) {
    console.error("Error verifying OTP:", error);
    throw error; // Re-throw specific errors
  }
});


// --- NEW: Moderate and Send Message Cloud Function (Free Plan Version) ---
exports.moderateAndSendMessage = functions.https.onCall(async (data, context) => {
    // 1. Check if user is logged in
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'You must be logged in to post.');
    }

    const { text, groupId, ...otherMessageData } = data;
    const uid = context.auth.uid;

    // 2. Check the message text using the bad-words filter
    if (text && text.trim().length > 0) {
        if (filter.isProfane(text)) {
            // If a bad word is found, reject the message.
            throw new functions.https.HttpsError('permission-denied', 'This message contains inappropriate language and was blocked.');
        }
    }

    // 3. If the check passes, save the message to Firestore
    const message = {
        ...otherMessageData,
        text: text,
        senderId: uid,
        groupId: groupId,
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
        seenBy: [uid],
    };

    await db.collection('groups').doc(groupId).collection('messages').add(message);

    return { status: 'success', message: 'Message sent successfully!' };
});