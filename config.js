/* plann'er — réglages Firebase (synchronisation iPhone ↔ iPad).
   Ces valeurs ne sont pas secrètes : la sécurité vient des règles Firestore. */
window.P = window.P || {};
P.FIREBASE = {
  apiKey: "AIzaSyCFRBALMS2jy3se2l1UV0a9s5BKmSZttbo",
  authDomain: "planner-naomi.firebaseapp.com",
  projectId: "planner-naomi",
  storageBucket: "planner-naomi.firebasestorage.app",
  messagingSenderId: "140805247378",
  appId: "1:140805247378:web:89836f4cefa2ade907f14b"
};
P.ALLOWED_HASHES = ['907c4bcb0b7ec247af89735ad3288eb672da2db1fd64a7f1fc14eb05846edc37'];
P.CLOUD = !!(P.FIREBASE && P.FIREBASE.apiKey);
