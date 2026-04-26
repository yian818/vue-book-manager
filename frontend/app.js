const { createApp } = Vue;

const API_BASE_URL = 'http://localhost:3000/api';

createApp({
  data() {
    return {
      books: [],
      loading: false,
      searchKeyword: '',
      message: '',
      messageType: 'success',
      newBook: {
        title: '',
        author: '',
        isbn: '',
        publishedDate: ''
      }
    };
  },
  mounted() {
    this.loadBooks();
  },
  methods: {
    showMessage(msg, type = 'success') {
      this.message = msg;
      this.messageType = type;
      setTimeout(() => {
        this.message = '';
      }, 3000);
    },
    
    async loadBooks() {
      this.loading = true;
      try {
        const response = await fetch(`${API_BASE_URL}/books`);
        if (response.ok) {
          this.books = await response.json();
          this.searchKeyword = '';
        } else {
          this.showMessage('加载图书列表失败', 'error');
        }
      } catch (error) {
        console.error('Error loading books:', error);
        this.showMessage('连接后端服务器失败，请确保后端服务已启动', 'error');
      } finally {
        this.loading = false;
      }
    },
    
    async searchBooks() {
      if (!this.searchKeyword.trim()) {
        this.showMessage('请输入搜索关键词', 'error');
        return;
      }
      
      this.loading = true;
      try {
        const response = await fetch(
          `${API_BASE_URL}/books/search?keyword=${encodeURIComponent(this.searchKeyword)}`
        );
        if (response.ok) {
          this.books = await response.json();
          if (this.books.length === 0) {
            this.showMessage('未找到匹配的图书', 'info');
          } else {
            this.showMessage(`找到 ${this.books.length} 本匹配的图书`, 'success');
          }
        } else {
          this.showMessage('搜索失败', 'error');
        }
      } catch (error) {
        console.error('Error searching books:', error);
        this.showMessage('连接后端服务器失败，请确保后端服务已启动', 'error');
      } finally {
        this.loading = false;
      }
    },
    
    async addBook() {
      try {
        const response = await fetch(`${API_BASE_URL}/books`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(this.newBook)
        });
        
        if (response.ok) {
          const addedBook = await response.json();
          this.showMessage(`图书 "${addedBook.title}" 添加成功！`, 'success');
          
          this.newBook = {
            title: '',
            author: '',
            isbn: '',
            publishedDate: ''
          };
          
          await this.loadBooks();
        } else {
          const errorData = await response.json();
          this.showMessage(errorData.error || '添加图书失败', 'error');
        }
      } catch (error) {
        console.error('Error adding book:', error);
        this.showMessage('连接后端服务器失败，请确保后端服务已启动', 'error');
      }
    }
  }
}).mount('#app');
