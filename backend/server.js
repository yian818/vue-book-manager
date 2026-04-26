const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

const DATA_DIR = path.join(__dirname, 'data');
const BOOKS_FILE = path.join(DATA_DIR, 'books.json');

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

app.use(cors());
app.use(bodyParser.json());

function readBooks() {
  try {
    const data = fs.readFileSync(BOOKS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    console.error('读取图书数据失败:', error);
    return [];
  }
}

function writeBooks(books) {
  try {
    fs.writeFileSync(BOOKS_FILE, JSON.stringify(books, null, 2));
    return true;
  } catch (error) {
    console.error('写入图书数据失败:', error);
    return false;
  }
}

function successResponse(data, message = '操作成功') {
  return {
    success: true,
    data,
    message
  };
}

function errorResponse(message, status = 400) {
  return {
    success: false,
    data: null,
    message
  };
}

app.get('/api/books', (req, res) => {
  const books = readBooks();
  res.json(successResponse(books, `共找到 ${books.length} 本图书`));
});

app.get('/api/books/:id', (req, res) => {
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
});

app.get('/api/books/search', (req, res) => {
  const { keyword } = req.query;
  
  if (!keyword || !keyword.trim()) {
    return res.status(400).json(errorResponse('请提供搜索关键词'));
  }
  
  const searchKeyword = keyword.toLowerCase().trim();
  const books = readBooks();
  
  const filteredBooks = books.filter(book => 
    book.title.toLowerCase().includes(searchKeyword) ||
    book.author.toLowerCase().includes(searchKeyword) ||
    book.isbn.includes(keyword.trim())
  );
  
  res.json(successResponse(filteredBooks, 
    filteredBooks.length > 0 
      ? `找到 ${filteredBooks.length} 本匹配的图书` 
      : '未找到匹配的图书'
  ));
});

app.post('/api/books', (req, res) => {
  const { title, author, isbn, publishedDate } = req.body;
  
  if (!title || !title.trim()) {
    return res.status(400).json(errorResponse('书名为必填项'));
  }
  if (!author || !author.trim()) {
    return res.status(400).json(errorResponse('作者为必填项'));
  }
  if (!isbn || !isbn.trim()) {
    return res.status(400).json(errorResponse('ISBN为必填项'));
  }
  
  const books = readBooks();
  
  const isbnExists = books.some(book => book.isbn === isbn.trim());
  if (isbnExists) {
    return res.status(400).json(errorResponse('该ISBN已存在，请检查是否重复添加'));
  }
  
  const maxId = books.length > 0 ? Math.max(...books.map(b => b.id)) : 0;
  const newId = maxId + 1;
  
  const newBook = {
    id: newId,
    title: title.trim(),
    author: author.trim(),
    isbn: isbn.trim(),
    publishedDate: publishedDate || null
  };
  
  books.push(newBook);
  
  if (!writeBooks(books)) {
    return res.status(500).json(errorResponse('保存图书数据失败'));
  }
  
  res.status(201).json(successResponse(newBook, `图书 "${newBook.title}" 添加成功`));
});

app.put('/api/books/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const { title, author, isbn, publishedDate } = req.body;
  
  if (isNaN(id)) {
    return res.status(400).json(errorResponse('无效的图书ID'));
  }
  
  if (!title || !title.trim()) {
    return res.status(400).json(errorResponse('书名为必填项'));
  }
  if (!author || !author.trim()) {
    return res.status(400).json(errorResponse('作者为必填项'));
  }
  if (!isbn || !isbn.trim()) {
    return res.status(400).json(errorResponse('ISBN为必填项'));
  }
  
  const books = readBooks();
  const bookIndex = books.findIndex(b => b.id === id);
  
  if (bookIndex === -1) {
    return res.status(404).json(errorResponse('未找到该图书'));
  }
  
  const isbnExists = books.some((book, index) => 
    book.isbn === isbn.trim() && index !== bookIndex
  );
  if (isbnExists) {
    return res.status(400).json(errorResponse('该ISBN已被其他图书使用'));
  }
  
  const updatedBook = {
    id,
    title: title.trim(),
    author: author.trim(),
    isbn: isbn.trim(),
    publishedDate: publishedDate || null
  };
  
  books[bookIndex] = updatedBook;
  
  if (!writeBooks(books)) {
    return res.status(500).json(errorResponse('保存图书数据失败'));
  }
  
  res.json(successResponse(updatedBook, `图书 "${updatedBook.title}" 更新成功`));
});

app.delete('/api/books/:id', (req, res) => {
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
  
  if (!writeBooks(books)) {
    return res.status(500).json(errorResponse('保存图书数据失败'));
  }
  
  res.json(successResponse(deletedBook, `图书 "${deletedBook.title}" 删除成功`));
});

app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json(errorResponse('服务器内部错误，请稍后重试'));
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
});
