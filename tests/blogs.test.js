const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const test = require('node:test');
const BlogStore = require('../lib/blog-store');
const { createApp } = require('../server');

async function createTemporaryStore(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-blog-store-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return { directory, store: new BlogStore(path.join(directory, 'blogs.json')) };
}

test('seeds the store and keeps created blogs across store instances', async (t) => {
  const { directory, store } = await createTemporaryStore(t);
  const initialBlogs = await store.getBlogs();

  assert.equal(initialBlogs.length, 2);

  const createdBlog = await store.createBlog({
    title: 'A new post',
    content: 'A short article.',
    summary: 'A short summary.'
  });
  const reopenedStore = new BlogStore(path.join(directory, 'blogs.json'));

  assert.deepEqual(await reopenedStore.getBlogs(), [createdBlog, ...initialBlogs]);
});

test('serializes concurrent creates without losing posts', async (t) => {
  const { store } = await createTemporaryStore(t);
  const createdBlogs = await Promise.all(
    ['First', 'Second', 'Third'].map((title) =>
      store.createBlog({ title, content: 'Content', summary: '' })
    )
  );

  const savedBlogs = await store.getBlogs();
  assert.equal(savedBlogs.length, 5);
  assert.deepEqual(
    savedBlogs.slice(0, 3).map((blog) => blog.title),
    createdBlogs.map((blog) => blog.title).reverse()
  );
});

test('does not replace a corrupt store during reads or creates', async (t) => {
  const { directory, store } = await createTemporaryStore(t);
  const storePath = path.join(directory, 'blogs.json');
  const corruptContents = '{not valid json';
  await fs.writeFile(storePath, corruptContents, 'utf8');

  await assert.rejects(store.getBlogs(), SyntaxError);
  await assert.rejects(
    store.createBlog({ title: 'A post', content: 'Content', summary: '' }),
    SyntaxError
  );
  assert.equal(await fs.readFile(storePath, 'utf8'), corruptContents);
});

test('blog API validates requests and persists successful creates', async (t) => {
  const { store } = await createTemporaryStore(t);
  const server = createApp(store).listen(0);
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  await once(server, 'listening');
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const invalidResponse = await fetch(`${baseUrl}/api/blogs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: '', content: 'Content' })
  });
  assert.equal(invalidResponse.status, 400);

  const createResponse = await fetch(`${baseUrl}/api/blogs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'From API', content: 'Saved content', summary: 'Summary' })
  });
  const createdBlog = await createResponse.json();
  assert.equal(createResponse.status, 201);
  assert.equal(createdBlog.title, 'From API');

  const listResponse = await fetch(`${baseUrl}/api/blogs`);
  const blogs = await listResponse.json();
  assert.equal(listResponse.status, 200);
  assert.ok(blogs.some((blog) => blog.id === createdBlog.id));
});
