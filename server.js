const express = require('express');
const path = require('path');
const BlogStore = require('./lib/blog-store');

const TITLE_LIMIT = 120;
const CONTENT_LIMIT = 4000;
const SUMMARY_LIMIT = 500;

function validateBlogInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Submit blog details as a JSON object.' };
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  const summary = body.summary === undefined ? '' : body.summary;

  if (!title) {
    return { error: 'Enter a title before saving.' };
  }
  if (title.length > TITLE_LIMIT) {
    return { error: `The title must be ${TITLE_LIMIT} characters or fewer.` };
  }
  if (!content) {
    return { error: 'Enter article content before saving.' };
  }
  if (content.length > CONTENT_LIMIT) {
    return { error: `The content must be ${CONTENT_LIMIT} characters or fewer.` };
  }
  if (typeof summary !== 'string' || summary.length > SUMMARY_LIMIT) {
    return { error: `The summary must be ${SUMMARY_LIMIT} characters or fewer.` };
  }

  return { blog: { title, content, summary: summary.trim() } };
}

function createApp(store = new BlogStore()) {
  const app = express();

  app.use(express.json({ limit: '32kb' }));
  app.use(express.static(path.join(__dirname, 'public')));

  app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  app.get('/api/blogs', async (req, res) => {
    try {
      res.json(await store.getBlogs());
    } catch (error) {
      console.error('Failed to load blogs:', error);
      res.status(500).json({ error: 'Blogs could not be loaded. Please try again later.' });
    }
  });

  app.post('/api/blogs', async (req, res) => {
    const validation = validateBlogInput(req.body);
    if (validation.error) {
      res.status(400).json({ error: validation.error });
      return;
    }

    try {
      const blog = await store.createBlog(validation.blog);
      res.status(201).json(blog);
    } catch (error) {
      console.error('Failed to save blog:', error);
      res.status(500).json({ error: 'The blog could not be saved. Please try again later.' });
    }
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    if (error.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Request body must contain valid JSON.' });
      return;
    }
    if (error.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request body is too large.' });
      return;
    }

    console.error('Unexpected request error:', error);
    res.status(500).json({ error: 'The request could not be completed.' });
  });

  return app;
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  createApp().listen(port, () => {
    console.log(`Blog app listening on http://localhost:${port}`);
  });
}

module.exports = { createApp };
