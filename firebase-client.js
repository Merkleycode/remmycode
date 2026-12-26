import { initializeApp, getApp, getApps } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getDatabase,
  get,
  limitToLast,
  onValue,
  push,
  query,
  ref,
  remove,
  set,
  update,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

// Paste the live config here (Firebase console > Project settings > Your apps).
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  databaseURL: "YOUR_DATABASE_URL",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_STORAGE_BUCKET",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Rejects missing IDs: an empty one would resolve to the parent node (e.g. all pairs).
// getDatabase() is called here, not at import, because it throws on the placeholder URL.
function nodeRef(node, ...ids) {
  if (ids.some((id) => typeof id !== "string" || !id || id.includes("/"))) {
    throw new Error(`Invalid ID for "${node}" path`);
  }
  return ref(getDatabase(app), [node, ...ids].join("/"));
}

const read = async (target) => (await get(target)).val();

// Every subscribeTo* helper returns its unsubscribe function.
const subscribe = (target, callback, onError) =>
  onValue(target, (snapshot) => callback(snapshot.val()), onError);

// --- Auth ---
export const signIn = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const signOut = () => firebaseSignOut(auth);
export const onAuthChange = (callback) => onAuthStateChanged(auth, callback);

// --- users/{uid} ---
export const getUser = async (uid) => read(nodeRef("users", uid));
export const setUser = async (uid, data) => set(nodeRef("users", uid), data);
export const updateUser = async (uid, changes) => update(nodeRef("users", uid), changes);
export const subscribeToUser = (uid, callback, onError) =>
  subscribe(nodeRef("users", uid), callback, onError);

// --- pairs/{pairId} ---
export const createPair = async (pairId, data) => set(nodeRef("pairs", pairId), data);
export const getPair = async (pairId) => read(nodeRef("pairs", pairId));
export const updatePair = async (pairId, changes) => update(nodeRef("pairs", pairId), changes);
export const deletePair = async (pairId) => remove(nodeRef("pairs", pairId));
export const subscribeToPair = (pairId, callback, onError) =>
  subscribe(nodeRef("pairs", pairId), callback, onError);

// --- locations/{pairId}/{uid} ---
export const setCurrentLocation = async (pairId, uid, location) =>
  set(nodeRef("locations", pairId, uid), location);
export const getCurrentLocation = async (pairId, uid) => read(nodeRef("locations", pairId, uid));
export const subscribeToLocation = (pairId, uid, callback, onError) =>
  subscribe(nodeRef("locations", pairId, uid), callback, onError);

// --- locationHistory/{pairId}/{uid}/{pushId} ---
// Reads return the newest `limit` entries as [{ id, ...entry }], oldest first.
const historyQuery = (pairId, uid, limit) =>
  query(nodeRef("locationHistory", pairId, uid), limitToLast(limit));

function toEntries(snapshot) {
  const entries = [];
  snapshot.forEach((child) => {
    entries.push({ ...child.val(), id: child.key });
  });
  return entries;
}

export const pushLocationHistory = async (pairId, uid, location) =>
  (await push(nodeRef("locationHistory", pairId, uid), location)).key;
export const getLocationHistory = async (pairId, uid, limit = 100) =>
  toEntries(await get(historyQuery(pairId, uid, limit)));
export const subscribeToLocationHistory = (pairId, uid, callback, limit = 100, onError) =>
  onValue(historyQuery(pairId, uid, limit), (snapshot) => callback(toEntries(snapshot)), onError);
