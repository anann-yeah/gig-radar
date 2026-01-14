import { Elysia, t } from 'elysia';
import { cors } from '@elysiajs/cors';
import Surreal from 'surrealdb';

const db = new Surreal();

async function connectDB() {
    console.log("⏳ Attempting to connect to SurrealDB...");
    try {
        // 1. Connect & Auth
        await db.connect('ws://db:8000/rpc');
        await db.signin({ username: 'root', password: 'root' });

        // 2. Select Namespace
        await db.use({ namespace: 'test', database: 'test' });

        // 3. Define Namespace & Database Safely
        try {
            await db.query('DEFINE NAMESPACE test;'); 
        } catch (e) { console.log("ℹ️ Namespace might already exist (Skipping)"); }

        try {
            await db.query('DEFINE DATABASE test;');
        } catch (e) { console.log("ℹ️ Database might already exist (Skipping)"); }
        
        console.log("✅ DB CONNECTED & READY");

    } catch (e) {
        console.error("❌ DB CONNECTION FAILED:", e);
        console.log("⚠️  Retrying in 5 seconds...");
        setTimeout(connectDB, 5000);
    }
}

// Start connection
await connectDB();

const app = new Elysia()
    .use(cors())
    
    // READ (Get List)
    .get('/gigs/nearby', async () => {
        try {
            const result = await db.query('SELECT * FROM gigs WHERE status = "OPEN" ORDER BY created_at DESC');
            return result[0] || [];
        } catch (err) {
            console.error("READ Error:", err);
            return [];
        }
    })

    // CREATE (Deploy - NOW UPDATED FOR MVP)
    .post('/gigs', async ({ body }) => {
        try {
            console.log("Creating Gig:", body);
            // Destructure the new fields: contact, owner_id, category
            const { title, price, lat, lng, contact, owner_id, category } = body;
            
            const record = {
                title,
                price: Number(price),
                lat: Number(lat),
                lng: Number(lng),
                contact,          // New: Phone/Email
                owner_id,         // New: Secret User ID
                category,         // New: For filtering
                status: 'OPEN',
                created_at: new Date().toISOString()
            };

            const created = await db.create('gigs', record);
            console.log("✅ Saved:", created);
            return created[0];
        } catch (err) {
            console.error("CREATE Error:", err);
            throw new Error("Failed to save gig");
        }
    }, {
        body: t.Object({
            title: t.String(),
            price: t.Numeric(),
            lat: t.Numeric(),
            lng: t.Numeric(),
            contact: t.String(),  // Added
            owner_id: t.String(), // Added
            category: t.String()  // Added
        })
    })

    // UPDATE (Mark Done - With ID Fix)
    .patch('/gigs/:id/done', async ({ params: { id } }) => {
        try {
            console.log("📥 UPDATE Request received for raw ID:", id);
            
            // Fix ID format
            let properID = id.includes(':') ? id : `gigs:${id}`;

            await db.query(`UPDATE type::thing($id) SET status = 'CLOSED'`, { 
                id: properID 
            });

            console.log("✅ Gig Closed Successfully in DB");
            return { success: true };
        } catch (err) {
            console.error("💥 UPDATE FAILED:", err);
            throw new Error("Database Update Failed");
        }
    }, {
        params: t.Object({ id: t.String() })
    })

    // DELETE (Permanently Remove - With ID Fix)
    .delete('/gigs/:id', async ({ params: { id } }) => {
        try {
            console.log("📥 DELETE Request for ID:", id);
            
            // Fix ID format
            let properID = id.includes(':') ? id : `gigs:${id}`;

            await db.query(`DELETE type::thing($id)`, { 
                id: properID 
            });

            console.log("🗑️ Gig Deleted Permanently");
            return { success: true };
        } catch (err) {
            console.error("💥 DELETE FAILED:", err);
            throw new Error("Database Delete Failed");
        }
    }, {
        params: t.Object({ id: t.String() })
    })

    // --- NEW: SEARCH PROXY ---
    // This lets the backend fetch coordinates so the browser doesn't get blocked
    .get('/search', async ({ query }) => {
        const q = query.q;
        if (!q) return [];

        try {
            console.log(`🔎 Searching for: ${q}`);
            // We use a custom User-Agent to look like a real app (prevents blocking)
            const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q as string)}`;
            const response = await fetch(url, {
                headers: { "User-Agent": "GigRadar-MVP/1.0" }
            });
            const data = await response.json();
            return data;
        } catch (error) {
            console.error("❌ Search Proxy Failed:", error);
            return [];
        }
    })

    .listen(3000);

console.log(`🦊 MVP Backend running on http://localhost:3000`);