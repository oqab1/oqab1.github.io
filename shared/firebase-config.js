/* Oqab student accounts - public Firebase web config.
   This is a public client identifier, not a secret: access is controlled by
   firestore.rules, not by hiding this file. Keep it in sync with the console
   snippet (Project settings -> Your apps -> Web app). */
window.OQ_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCxVMnN_HgZrqgeoSg42JwuRVy2qk8zXaQ",
  authDomain: "oqab-students.firebaseapp.com",
  projectId: "oqab-students",
  storageBucket: "oqab-students.firebasestorage.app",
  messagingSenderId: "625875928821",
  appId: "1:625875928821:web:851b380e575233d38227bc"
};

/* How a class student's PIN is checked.
   'browser'  = Firebase Auth password check on Google's servers plus a class-code
                check in the page. No Cloud Function, no card, no Blaze.
   'function' = the classSignIn Cloud Function verifies code + class code + PIN and
                returns a custom token. Kept in the repo, undeployed, for the day the
                teacher wants a reset button of his own.
   Switching is this one line and nothing else. */
window.OQ_ACCOUNT_CONFIG = { pinMode: 'browser' };
