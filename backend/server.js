const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

const DATA_DIR = path.join(__dirname, 'data');
const BOOKS_FILE = path.join(DATA_DIR, 'books.json');
const LOCK_FILE = path.join(DATA_DIR, '.lock');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

if (!fs.existsSync(BOOKS_FILE)) {
  const defaultBooks = [
    { id: 1, title: 'JavaScript高级程序设计', author: 'Nicholas C. Zakas', isbn: '9787115545381', publishedDate: '2020-10-01' },
    { id: 2, title: 'Vue.js设计与实现', author: '霍春阳', isbn: '9787115583864', publishedDate: '2022-01-01' },
    { id: 3, title: 'Node.js实战', author: 'Mike Cantelon', isbn: '9787115352460', publishedDate: '2014-06-01' }
  ];
  fs.writeFileSync(BOOKS_FILE, JSON.stringify(defaultBooks, null, 2));
}

let isFileLocked = false;
let lockQueue = [];

const requestCounts = new Map();
const RATE_LIMIT_WINDOW = 1000;
const MAX_REQUESTS_PER_WINDOW = 10;

function acquireLock() {
  return new Promise((resolve, reject) => {
    if (!isFileLocked) {
      isFileLocked = true;
      resolve();
    } else {
      lockQueue.push(resolve);
    }
    
    setTimeout(() => {
      if (isFileLocked) {
        isFileLocked = false;
        if (lockQueue.length > 0) {
          const nextResolve = lockQueue.shift();
          isFileLocked = true;
          nextResolve();
        }
        reject(new Error('获取文件锁超时'));
      }
    }, 5000);
  });
}

function releaseLock() {
  isFileLocked = false;
  if (lockQueue.length > 0) {
    const nextResolve = lockQueue.shift();
    isFileLocked = true;
    nextResolve();
  }
}

function rateLimitMiddleware(req, res, next) {
  const clientIP = req.ip || req.connection.remoteAddress || 'unknown';
  const now = Date.now();
  
  if (!requestCounts.has(clientIP)) {
    requestCounts.set(clientIP, { count: 0, windowStart: now });
  }
  
  const clientData = requestCounts.get(clientIP);
  
  if (now - clientData.windowStart > RATE_LIMIT_WINDOW) {
    clientData.count = 0;
    clientData.windowStart = now;
  }
  
  if (clientData.count >= MAX_REQUESTS_PER_WINDOW) {
    return res.status(429).json(errorResponse('请求过于频繁，请稍后再试'));
  }
  
  clientData.count++;
  next();
}

app.use(cors());
app.use(bodyParser.json());
app.use(rateLimitMiddleware);

function readBooks() {
  try {
    const data = fs.readFileSync(BOOKS_FILE, 'utf-8');
    const books = JSON.parse(data);
    if (!Array.isArray(books)) {
      console.error('数据格式错误，不是数组');
      return [];
    }
    return books;
  } catch (error) {
    console.error('读取图书数据失败:', error);
    return [];
  }
}

async function writeBooks(books) {
  try {
    await acquireLock();
    fs.writeFileSync(BOOKS_FILE, JSON.stringify(books, null, 2));
    releaseLock();
    return true;
  } catch (error) {
    console.error('写入图书数据失败:', error);
    releaseLock();
    return false;
  }
}

function successResponse(data, message = '操作成功') {
  return {
    success: true,
    data,
    message,
    timestamp: new Date().toISOString()
  };
}

function errorResponse(message, status = 400) {
  return {
    success: false,
    data: null,
    message,
    timestamp: new Date().toISOString()
  };
}

function validateBookData(data, isUpdate = false) {
  const errors = [];
  const { title, author, isbn, publishedDate } = data;
  
  if (!isUpdate || title !== undefined) {
    if (!title || typeof title !== 'string' || !title.trim()) {
      errors.push('书名为必填项');
    } else if (title.trim().length > 200) {
      errors.push('书名不能超过200个字符');
    }
  }
  
  if (!isUpdate || author !== undefined) {
    if (!author || typeof author !== 'string' || !author.trim()) {
      errors.push('作者为必填项');
    } else if (author.trim().length > 100) {
      errors.push('作者不能超过100个字符');
    }
  }
  
  if (!isUpdate || isbn !== undefined) {
    if (!isbn || typeof isbn !== 'string' || !isbn.trim()) {
      errors.push('ISBN为必填项');
    } else if (!/^[\d\-Xx]+$/.test(isbn.trim())) {
      errors.push('ISBN格式不正确');
    }
  }
  
  if (publishedDate !== undefined && publishedDate !== null && publishedDate !== '') {
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(publishedDate)) {
      errors.push('出版日期格式不正确，应为YYYY-MM-DD');
    } else {
      const date = new Date(publishedDate);
      if (isNaN(date.getTime())) {
        errors.push('出版日期不是有效的日期');
      }
    }
  }
  
  return errors;
}

app.get('/api/books', (req, res) => {
  try {
    const books = readBooks();
    res.json(successResponse(books, `共找到 ${books.length} 本图书`));
  } catch (error) {
    console.error('获取图书列表失败:', error);
    res.status(500).json(errorResponse('获取图书列表失败，请稍后重试'));
  }
});

app.get('/api/books/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    
    if (isNaN(id)) {
      return res.status(400).json(errorResponse('无效的图书ID'));
    }
    
    const books = readBooks();
    const book = books.find(b => b.id === id);
    
    if (!book) {
      return res.status(404).json(errorResponse('未找到该图书'));
    }
    
    res.json(successResponse(book, '获取图书详情成功'));
  } catch (error) {
    console.error('获取图书详情失败:', error);
    res.status(500).json(errorResponse('获取图书详情失败，请稍后重试'));
  }
});

app.get('/api/books/search', (req, res) => {
  try {
    const { keyword } = req.query;
    
    if (!keyword || !keyword.trim()) {
      return res.status(400).json(errorResponse('请提供搜索关键词'));
    }
    
    const trimmedKeyword = keyword.trim();
    if (trimmedKeyword.length > 100) {
      return res.status(400).json(errorResponse('搜索关键词不能超过100个字符'));
    }
    
    const searchKeyword = trimmedKeyword.toLowerCase();
    const books = readBooks();
    
    const filteredBooks = books.filter(book => 
      (book.title && book.title.toLowerCase().includes(searchKeyword)) ||
      (book.author && book.author.toLowerCase().includes(searchKeyword)) ||
      (book.isbn && book.isbn.includes(trimmedKeyword))
    );
    
    res.json(successResponse(filteredBooks, 
      filteredBooks.length > 0 
        ? `找到 ${filteredBooks.length} 本匹配的图书` 
        : '未找到匹配的图书'
    ));
  } catch (error) {
    console.error('搜索图书失败:', error);
    res.status(500).json(errorResponse('搜索图书失败，请稍后重试'));
  }
});

app.post('/api/books', async (req, res) => {
  try {
    const { title, author, isbn, publishedDate } = req.body;
    
    const validationErrors = validateBookData(req.body, false);
    if (validationErrors.length > 0) {
      return res.status(400).json(errorResponse(validationErrors.join('；')));
    }
    
    const books = readBooks();
    
    const trimmedIsbn = isbn.trim();
    const isbnExists = books.some(book => book.isbn === trimmedIsbn);
    if (isbnExists) {
      return res.status(400).json(errorResponse('该ISBN已存在，请检查是否重复添加'));
    }
    
    const maxId = books.length > 0 ? Math.max(...books.map(b => b.id)) : 0;
    const newId = maxId + 1;
    
    const newBook = {
      id: newId,
      title: title.trim(),
      author: author.trim(),
      isbn: trimmedIsbn,
      publishedDate: publishedDate || null
    };
    
    books.push(newBook);
    
    const writeSuccess = await writeBooks(books);
    if (!writeSuccess) {
      return res.status(500).json(errorResponse('保存图书数据失败，请稍后重试'));
    }
    
    res.status(201).json(successResponse(newBook, `图书 "${newBook.title}" 添加成功`));
  } catch (error) {
    console.error('添加图书失败:', error);
    res.status(500).json(errorResponse('添加图书失败，请稍后重试'));
  }
});

app.put('/api/books/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { title, author, isbn, publishedDate } = req.body;
    
    if (isNaN(id)) {
      return res.status(400).json(errorResponse('无效的图书ID'));
    }
    
    const validationErrors = validateBookData(req.body, true);
    if (validationErrors.length > 0) {
      return res.status(400).json(errorResponse(validationErrors.join('；')));
    }
    
    const books = readBooks();
    const bookIndex = books.findIndex(b => b.id === id);
    
    if (bookIndex === -1) {
      return res.status(404).json(errorResponse('未找到该图书'));
    }
    
    if (isbn !== undefined) {
      const trimmedIsbn = isbn.trim();
      const isbnExists = books.some((book, index) => 
        book.isbn === trimmedIsbn && index !== bookIndex
      );
      if (isbnExists) {
        return res.status(400).json(errorResponse('该ISBN已被其他图书使用'));
      }
    }
    
    const currentBook = books[bookIndex];
    const updatedBook = {
      id,
      title: title !== undefined ? title.trim() : currentBook.title,
      author: author !== undefined ? author.trim() : currentBook.author,
      isbn: isbn !== undefined ? isbn.trim() : currentBook.isbn,
      publishedDate: publishedDate !== undefined ? (publishedDate || null) : currentBook.publishedDate
    };
    
    books[bookIndex] = updatedBook;
    
    const writeSuccess = await writeBooks(books);
    if (!writeSuccess) {
      return res.status(500).json(errorResponse('保存图书数据失败，请稍后重试'));
    }
    
    res.json(successResponse(updatedBook, `图书 "${updatedBook.title}" 更新成功`));
  } catch (error) {
    console.error('更新图书失败:', error);
    res.status(500).json(errorResponse('更新图书失败，请稍后重试'));
  }
});

app.delete('/api/books/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    
    if (isNaN(id)) {
      return res.status(400).json(errorResponse('无效的图书ID'));
    }
    
    const books = readBooks();
    const bookIndex = books.findIndex(b => b.id === id);
    
    if (bookIndex === -1) {
      return res.status(404).json(errorResponse('未找到该图书'));
    }
    
    const deletedBook = books[bookIndex];
    books.splice(bookIndex, 1);
    
    const writeSuccess = await writeBooks(books);
    if (!writeSuccess) {
      return res.status(500).json(errorResponse('保存图书数据失败，请稍后重试'));
    }
    
    res.json(successResponse(deletedBook, `图书 "${deletedBook.title}" 删除成功`));
  } catch (error) {
    console.error('删除图书失败:', error);
    res.status(500).json(errorResponse('删除图书失败，请稍后重试'));
  }
});

app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json(errorResponse('服务器内部错误，请稍后重试'));
});

process.on('uncaughtException', (err) => {
  console.error('未捕获的异常:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('未处理的Promise拒绝:', reason);
});

app.listen(PORT, () => {
  console.log(`图书管理系统后端API运行在 http://localhost:${PORT}`);
  console.log('API端点:');
  console.log('  GET    /api/books          - 获取所有图书');
  console.log('  GET    /api/books/:id      - 获取单个图书');
  console.log('  GET    /api/books/search   - 搜索图书');
  console.log('  POST   /api/books          - 新增图书');
  console.log('  PUT    /api/books/:id      - 更新图书');
  console.log('  DELETE /api/books/:id      - 删除图书');
  console.log(`数据文件: ${BOOKS_FILE}`);
  console.log('安全特性:');
  console.log('  - 文件锁机制 (防止并发写入冲突)');
  console.log('  - 请求速率限制 (1秒内最多10次请求)');
  console.log('  - 输入数据验证');
  console.log('  - 异常捕获处理');
});
