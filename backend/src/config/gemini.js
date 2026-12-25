import dns from "dns";
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

// Prefer IPv4 DNS resolution even when gemini.js is imported outside server.js
dns.setDefaultResultOrder("ipv4first");

const genAI = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

export default genAI;