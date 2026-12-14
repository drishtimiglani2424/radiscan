# RADISCAN AI — Clinical Orthopedic & Radiology Learning Lab

Interactive educational workspace for medical students and clinicians to explore radiographic trauma, practice biomechanical calipers, and build daily diagnostic habits with **Daily Practice**.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file in the `radiscan/` directory (`.env` is gitignored):
   ```env
   VITE_GEMINI_API_KEY="your-google-gemini-api-key"
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

## Daily Practice & Gemini API Security Note

The **Daily Practice** feature generates 15 structured multiple-choice questions on any topic directly from the browser using `@google/genai` (`gemini-3.8-flash`) and `import.meta.env.VITE_GEMINI_API_KEY`.

> **Production Security Note:** Any `VITE_*` environment variable is embedded into the client-side JavaScript bundle and is visible in browser network/source inspection. **For production deployments, move the Gemini API call (`src/services/gemini.js`) behind a server-side backend proxy** (e.g., an Express route or serverless function) that attaches the secret API key on the server and enforces rate limiting and authentication.
