const TITLE_LIMIT = 120;
const CONTENT_LIMIT = 4000;
const SUMMARY_LIMIT = 280;

const blogListEl = document.getElementById('blog-list');
const detailEl = document.getElementById('blog-detail');
const appStatusEl = document.getElementById('app-status');
const createBlogBtn = document.getElementById('create-blog-btn');
const modalBackdrop = document.getElementById('modal-backdrop');
const closeModalBtn = document.getElementById('close-modal-btn');
const cancelBtn = document.getElementById('cancel-btn');
const form = document.getElementById('blog-form');
const titleInput = document.getElementById('blog-title');
const contentInput = document.getElementById('blog-content');
const summaryInput = document.getElementById('blog-summary');
const formErrorEl = document.getElementById('form-error');
const generateSummaryBtn = document.getElementById('generate-summary-btn');

let blogs = [];
let selectedBlogId = null;
let blogsUnavailable = false;
let blogsLoading = true;

function showStorageNotice(message) {
  appStatusEl.textContent = message;
  appStatusEl.hidden = false;
}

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

async function loadBlogs() {
  try {
    const response = await fetch('/api/blogs');
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Blogs could not be loaded.');
    }
    if (!Array.isArray(result) || !result.every(isBlog)) {
      throw new Error('The server returned blog data in an invalid format.');
    }

    blogs = result;
    selectedBlogId = blogs[0]?.id ?? null;
    blogsUnavailable = false;
    appStatusEl.hidden = true;
  } catch (error) {
    blogsUnavailable = true;
    showStorageNotice(`Blogs could not be loaded: ${error.message}`);
  } finally {
    blogsLoading = false;
  }

  renderBlogList();
  renderSelectedBlog();
}

function formatDate(input) {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function generateSummary(content) {
  const cleanText = content.trim().replace(/\s+/g, ' ');
  if (!cleanText) {
    return '';
  }

  const sentences = cleanText.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [cleanText];
  let summary = '';

  for (const sentence of sentences) {
    const candidate = summary ? `${summary} ${sentence.trim()}` : sentence.trim();
    if (candidate.length > SUMMARY_LIMIT) {
      if (!summary) {
        return `${candidate.slice(0, SUMMARY_LIMIT - 1).trimEnd()}…`;
      }
      break;
    }
    summary = candidate;
  }

  return summary || cleanText.slice(0, SUMMARY_LIMIT).trimEnd();
}

function createTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  element.className = className;
  element.textContent = text;
  return element;
}

function renderBlogList() {
  blogListEl.replaceChildren();

  if (!blogs.length) {
    const message = blogsUnavailable
      ? 'Blogs are unavailable right now.'
      : 'No blogs yet. Create one to get started.';
    blogListEl.append(createTextElement('p', 'list-empty', message));
    return;
  }

  const sortedBlogs = blogs.slice().sort((first, second) => {
    return new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime();
  });

  for (const blog of sortedBlogs) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `blog-card-button${blog.id === selectedBlogId ? ' active' : ''}`;
    card.setAttribute('aria-current', blog.id === selectedBlogId ? 'true' : 'false');
    card.append(
      createTextElement('span', 'blog-card-title', blog.title),
      createTextElement('span', 'blog-card-meta', formatDate(blog.createdAt)),
      createTextElement('span', 'blog-card-excerpt', blog.summary || generateSummary(blog.content))
    );
    card.addEventListener('click', () => {
      selectedBlogId = blog.id;
      renderBlogList();
      renderSelectedBlog();
    });

    const cardWrapper = document.createElement('article');
    cardWrapper.className = `blog-card${blog.id === selectedBlogId ? ' active' : ''}`;
    cardWrapper.append(card);
    blogListEl.append(cardWrapper);
  }
}

function renderSelectedBlog() {
  const blog = blogs.find((item) => item.id === selectedBlogId);
  detailEl.replaceChildren();

  if (!blog) {
    detailEl.className = 'blog-detail empty-state';
    detailEl.append(
      createTextElement('h2', '', 'Select a blog to read'),
      createTextElement('p', '', 'Choose an article from the sidebar to view the full content.')
    );
    return;
  }

  detailEl.className = 'blog-detail';
  detailEl.append(
    createTextElement('div', 'blog-meta', formatDate(blog.createdAt)),
    createTextElement('h2', '', blog.title)
  );

  const summaryBox = document.createElement('section');
  summaryBox.className = 'summary-box';
  summaryBox.setAttribute('aria-label', 'Generated summary');
  summaryBox.append(
    createTextElement('h3', '', 'Generated summary'),
    createTextElement('p', '', blog.summary || generateSummary(blog.content))
  );
  detailEl.append(summaryBox, createTextElement('div', 'content', blog.content));
}

function clearFormError() {
  formErrorEl.textContent = '';
  formErrorEl.hidden = true;
}

function showFormError(message) {
  formErrorEl.textContent = message;
  formErrorEl.hidden = false;
}

function openModal() {
  form.reset();
  clearFormError();
  modalBackdrop.classList.remove('hidden');
  modalBackdrop.setAttribute('aria-hidden', 'false');
  titleInput.focus();
}

function closeModal() {
  modalBackdrop.classList.add('hidden');
  modalBackdrop.setAttribute('aria-hidden', 'true');
  clearFormError();
  form.reset();
  createBlogBtn.focus();
}

function validateInput(title, content) {
  if (!title) {
    throw new Error('Enter a title before saving.');
  }
  if (title.length > TITLE_LIMIT) {
    throw new Error(`The title must be ${TITLE_LIMIT} characters or fewer.`);
  }
  if (!content) {
    throw new Error('Enter article content before saving.');
  }
  if (content.length > CONTENT_LIMIT) {
    throw new Error(`The content must be ${CONTENT_LIMIT} characters or fewer.`);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormError();

  if (blogsLoading) {
    showFormError('Blogs are still loading. Please try again in a moment.');
    return;
  }

  const title = titleInput.value.trim();
  const content = contentInput.value.trim();

  try {
    validateInput(title, content);
  } catch (error) {
    showFormError(error.message);
    return;
  }

  const newBlogData = {
    title,
    content,
    summary: summaryInput.value.trim() || generateSummary(content)
  };
  let newBlog;

  try {
    const response = await fetch('/api/blogs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newBlogData)
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'The blog could not be saved.');
    }
    if (!isBlog(result)) {
      throw new Error('The server returned blog data in an invalid format.');
    }
    newBlog = result;
  } catch (error) {
    showFormError(error.message);
    return;
  }

  blogs = [newBlog, ...blogs];
  selectedBlogId = newBlog.id;
  renderBlogList();
  renderSelectedBlog();
  closeModal();
});

generateSummaryBtn.addEventListener('click', () => {
  const content = contentInput.value.trim();
  if (!content) {
    showFormError('Enter article content before generating a summary.');
    contentInput.focus();
    return;
  }

  clearFormError();
  summaryInput.value = generateSummary(content);
});

createBlogBtn.addEventListener('click', openModal);
closeModalBtn.addEventListener('click', closeModal);
cancelBtn.addEventListener('click', closeModal);

modalBackdrop.addEventListener('click', (event) => {
  if (event.target === modalBackdrop) {
    closeModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !modalBackdrop.classList.contains('hidden')) {
    closeModal();
  }
});

loadBlogs();
