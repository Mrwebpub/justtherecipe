# JustTheRecipe 🍽️

**No life stories. No pop-ups. Free forever.**

JustTheRecipe is a high-performance, zero-fluff recipe discovery and management platform. It is designed as a static site for instant load times and absolute privacy, with all user data persisted locally.

## ✨ Key Features
- **🍽️ Discover:** Browse recipes with a high-efficiency, metadata-rich interface.
- **🧊 Fridge Matcher:** An interactive ingredient selector that ranks recipes based on what you already have.
- **🍳 My Kitchen:** Personal space for Favorites, Weekly Meal Planning, Consolidated Grocery Lists, and Cooking Notes.
- **➕ Submit Recipe:** A streamlined, zero-friction recipe creation form.
- **👤 User Profiles:** Support for US Customary vs. Metric unit auto-conversion.

## 🚀 Quick Start
1. **Local Preview:** Open `index.html` in any modern web browser.
2. **Server Preview:**
   ```bash
   python3 -m http.server 8080
   ```
   Visit `http://localhost:8080` in your browser.

## 📁 Project Structure
- `index.html` - The complete live site (Frontend + Logic + State).
- `assets/` - Standalone vector assets (icons, fallbacks).
- `recipe-site-rules.md` - The locked design and architecture specifications.
- `fetch_recipe_photos.py` - Python utility for fetching recipe imagery via APIs.
- `README-FOR-CLAUDE.md` - Technical handoff documentation for AI agents.

## 🛠️ Technical Architecture
The project uses a **Single-File State Architecture**. All recipes and user preferences are stored in `localStorage`. This makes the site trivially portable and ready to be connected to a backend (like Supabase or PostgreSQL) by swapping the in-memory data for an API endpoint.
