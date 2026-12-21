const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const DEFAULT_BLOGS = [
  {
    id: 'post-1',
    title: 'The power of small daily habits',
    content:
      'A consistent routine can transform vague intentions into measurable progress. Small habits, such as writing for ten minutes each morning, help people create momentum without requiring dramatic lifestyle changes. Over time, these repeated actions compound into meaningful results. The key is to make them easy to begin, visible in your day, and enjoyable enough to continue. That approach creates sustainable growth rather than short bursts of motivation.',
    summary:
      'Build momentum through small, repeatable actions that are easy to sustain and gradually compound into meaningful progress.',
    createdAt: '2024-09-05T10:00:00.000Z'
  },
  {
    id: 'post-2',
    title: 'Why thoughtful design matters',
    content:
      'Design is not only about visual appearance but also about clarity and usability. When a product is easy to understand, users can focus on the value it provides instead of struggling with confusion. Thoughtful design reduces friction, increases trust, and supports better decision-making. Teams that prioritize usability create experiences that feel intuitive, calm, and productive for everyone involved.',
    summary:
      'Great design combines clarity, usability, and trust to reduce friction and help users focus on value.',
    createdAt: '2024-09-12T09:30:00.000Z'
  }
];

function isBlog(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.content === 'string' &&
    typeof value.summary === 'string' &&
    typeof value.createdAt === 'string'
  );
}

class BlogStore {
  constructor(filePath = path.join(__dirname, '..', 'data', 'blogs.json')) {
    this.filePath = filePath;
    this.writeQueue = Promise.resolve();
    this.initialization = null;
  }

  ensureInitialized() {
    if (!this.initialization) {
      this.initialization = this.initialize();
    }

    return this.initialization;
  }

  async initialize() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });

    try {
      await fs.access(this.filePath);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }

      await this.writeBlogsToDisk(DEFAULT_BLOGS);
    }
  }

  async getBlogs() {
    await this.ensureInitialized();
    return this.readBlogsFromDisk();
  }

  createBlog({ title, content, summary }) {
    const operation = this.writeQueue.then(async () => {
      await this.ensureInitialized();
      const blogs = await this.readBlogsFromDisk();
      const blog = {
        id: crypto.randomUUID(),
        title,
        content,
        summary,
        createdAt: new Date().toISOString()
      };

      await this.writeBlogsToDisk([blog, ...blogs]);
      return blog;
    });

    this.writeQueue = operation.then(
      () => undefined,
      () => undefined
    );

    return operation;
  }

  async readBlogsFromDisk() {
    const contents = await fs.readFile(this.filePath, 'utf8');
    const blogs = JSON.parse(contents);

    if (!Array.isArray(blogs) || !blogs.every(isBlog)) {
      throw new Error('Blog data file has an invalid format.');
    }

    return blogs;
  }

  async writeBlogsToDisk(blogs) {
    const temporaryPath = `${this.filePath}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(temporaryPath, JSON.stringify(blogs, null, 2), 'utf8');
    await fs.rename(temporaryPath, this.filePath);
  }
}

module.exports = BlogStore;
