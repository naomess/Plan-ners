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
P.ALLOWED_HASHES = []; // vide : toutes les adresses peuvent créer leur compte (chacun ne voit que ses données)
P.CLOUD = !!(P.FIREBASE && P.FIREBASE.apiKey);
