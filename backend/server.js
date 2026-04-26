const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json());

let books = [
  { id: 1, title: 'JavaScript高级程序设计', author: 'Nicholas C. Zakas', isbn: '9787115545381', publishedDate: '2020-10-01' },
  { id: 2, title: 'Vue.js设计与实现', author: '霍春阳', isbn: '9787115583864', publishedDate: '2022-01-01' },
  { id: 3, title: 'Node.js实战', author: 'Mike Cantelon', isbn: '9787115352460', publishedDate: '2014-06-01' }
];

let nextId = 4;

app.get('/api/books', (req, res) => {
  res.json(books);
});

app.get('/api/books/search', (req, res) => {
  const { keyword } = req.query;
  if (!keyword) {
    return res.status(400).json({ error: '请提供搜索关键词' });
  }
  
  const searchKeyword = keyword.toLowerCase();
  const filteredBooks = books.filter(book => 
    book.title.toLowerCase().includes(searchKeyword) ||
    book.author.toLowerCase().includes(searchKeyword) ||
    book.isbn.includes(keyword)
  );
  
  res.json(filteredBooks);
});

app.post('/api/books', (req, res) => {
  const { title, author, isbn, publishedDate } = req.body;
  
  if (!title || !author || !isbn) {
    return res.status(400).json({ error: '书名、作者和ISBN为必填项' });
  }
  
  const newBook = {
    id: nextId++,
    title,
    author,
    isbn,
    publishedDate: publishedDate || null
  };
  
  books.push(newBook);
  res.status(201).json(newBook);
});

app.listen(PORT, () => {
  console.log(`图书管理系统后端API运行在 http://localhost:${PORT}`);
  console.log(`API端点: GET /api/books, GET /api/books/search, POST /api/books`);
});
