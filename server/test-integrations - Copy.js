const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const mongoose = require('mongoose');
const { Pinecone } = require('@pinecone-database/pinecone');
const { GoogleGenerativeAI } = require('@google/generative-ai');

async function testConnections() {
  console.log('--- Starting Integration Tests ---\n');

  // 0. Test Env Variables
  console.log('Checking Environment Variables...');
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length > 32) {
    console.log('✅ JWT_SECRET: is set and has sufficient length');
  } else {
    console.error('❌ JWT_SECRET: is NOT set or is too short');
  }


  // 1. Test MongoDB
  console.log('Testing MongoDB Connection...');
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ MongoDB: Connection Successful');
  } catch (error) {
    console.error('❌ MongoDB: Connection Failed', error.message);
  } finally {
    await mongoose.disconnect();
  }

  // 2. Test Pinecone
  console.log('\nTesting Pinecone Connection...');
  try {
    const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
    const indexes = await pc.listIndexes();
    console.log(`✅ Pinecone: Connection Successful. Indexes found: ${indexes.indexes?.map(i => i.name).join(', ') || 'None'}`);
    
    // Check if configured index exists
    const targetIndex = process.env.PINECONE_INDEX_NAME;
    const exists = indexes.indexes?.some(i => i.name === targetIndex);
    if (exists) {
        console.log(`   (Target index '${targetIndex}' exists)`);
    } else {
        console.warn(`   (⚠️ Target index '${targetIndex}' NOT found in list. It will need to be created.)`);
    }

  } catch (error) {
    console.error('❌ Pinecone: Connection Failed', error.message);
  }

  // 3. Test Gemini
  console.log('\nTesting Gemini API...');
  try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
    const result = await model.generateContent("Say 'Gemini is working' if you can read this.");
    const response = await result.response;
    const text = response.text();
    console.log(`✅ Gemini: Connection Successful. Response: "${text.trim()}"`);
  } catch (error) {
    console.error('❌ Gemini: Connection Failed', error.message);
  }

  console.log('\n--- Tests Completed ---');
}

testConnections();
