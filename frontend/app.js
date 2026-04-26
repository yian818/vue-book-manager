const { createApp } = Vue;

const API_BASE_URL = 'http://localhost:3000/api';

createApp({
  data() {
    return {
      books: [],
      loading: false,
      submitting: false,
      searchKeyword: '',
      message: '',
      messageType: 'success',
      messageTimeout: null,
      newBook: {
        title: '',
        author: '',
        isbn: '',
        publishedDate: ''
      },
      showEditModal: false,
      editBook: {
        id: null,
        title: '',
        author: '',
        isbn: '',
        publishedDate: ''
      },
      showDeleteModal: false,
      deleteBook: null
    };
  },
  mounted() {
    this.loadBooks();
  },
  methods: {
    showMessage(msg, type = 'success', duration = 4000) {
      if (this.messageTimeout) {
        clearTimeout(this.messageTimeout);
      }
      this.message = msg;
      this.messageType = type;
      this.messageTimeout = setTimeout(() => {
        this.message = '';
      }, duration);
    },
    
    closeMessage() {
      if (this.messageTimeout) {
        clearTimeout(this.messageTimeout);
      }
      this.message = '';
    },
    
    getMessageIcon() {
      const icons = {
        success: '✓',
        error: '✕',
        info: 'ℹ',
        warning: '⚠'
      };
      return icons[this.messageType] || 'ℹ';
    },
    
    async handleResponse(response, successMsg = '操作成功') {
      try {
        const result = await response.json();
        
        if (result.success) {
          this.showMessage(result.message || successMsg, 'success');
          return { success: true, data: result.data };
        } else {
          this.showMessage(result.message || '操作失败', 'error');
          return { success: false, data: null };
        }
      } catch (error) {
        console.error('解析响应失败:', error);
        this.showMessage('服务器响应格式错误', 'error');
        return { success: false, data: null };
      }
    },
    
    async loadBooks() {
      this.loading = true;
      try {
        const response = await fetch(`${API_BASE_URL}/books`);
        const result = await this.handleResponse(response);
        
        if (result.success) {
          this.books = result.data || [];
          this.searchKeyword = '';
        }
      } catch (error) {
        console.error('加载图书列表失败:', error);
        this.showMessage('连接后端服务器失败，请确保后端服务已启动 (http://localhost:3000)', 'error');
      } finally {
        this.loading = false;
      }
    },
    
    async searchBooks() {
      if (!this.searchKeyword.trim()) {
        this.showMessage('请输入搜索关键词', 'warning');
        return;
      }
      
      this.loading = true;
      try {
        const response = await fetch(
          `${API_BASE_URL}/books/search?keyword=${encodeURIComponent(this.searchKeyword.trim())}`
        );
        const result = await this.handleResponse(response);
        
        if (result.success) {
          this.books = result.data || [];
        }
      } catch (error) {
        console.error('搜索图书失败:', error);
        this.showMessage('连接后端服务器失败，请确保后端服务已启动', 'error');
      } finally {
        this.loading = false;
      }
    },
    
    async addBook() {
      if (this.submitting) return;
      
      this.submitting = true;
      try {
        const response = await fetch(`${API_BASE_URL}/books`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(this.newBook)
        });
        
        const result = await this.handleResponse(response);
        
        if (result.success) {
          this.newBook = {
            title: '',
            author: '',
            isbn: '',
            publishedDate: ''
          };
          
          await this.loadBooks();
        }
      } catch (error) {
        console.error('添加图书失败:', error);
        this.showMessage('连接后端服务器失败，请确保后端服务已启动', 'error');
      } finally {
        this.submitting = false;
      }
    },
    
    openEditModal(book) {
      this.editBook = {
        id: book.id,
        title: book.title,
        author: book.author,
        isbn: book.isbn,
        publishedDate: book.publishedDate || ''
      };
      this.showEditModal = true;
    },
    
    closeEditModal() {
      this.showEditModal = false;
      this.editBook = {
        id: null,
        title: '',
        author: '',
        isbn: '',
        publishedDate: ''
      };
    },
    
    async updateBook() {
      if (this.submitting || !this.editBook.id) return;
      
      this.submitting = true;
      try {
        const response = await fetch(`${API_BASE_URL}/books/${this.editBook.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            title: this.editBook.title,
            author: this.editBook.author,
            isbn: this.editBook.isbn,
            publishedDate: this.editBook.publishedDate || null
          })
        });
        
        const result = await this.handleResponse(response);
        
        if (result.success) {
          this.closeEditModal();
          await this.loadBooks();
        }
      } catch (error) {
        console.error('更新图书失败:', error);
        this.showMessage('连接后端服务器失败，请确保后端服务已启动', 'error');
      } finally {
        this.submitting = false;
      }
    },
    
    confirmDelete(book) {
      this.deleteBook = book;
      this.showDeleteModal = true;
    },
    
    closeDeleteModal() {
      this.showDeleteModal = false;
      this.deleteBook = null;
    },
    
    async deleteBook() {
      if (this.submitting || !this.deleteBook) return;
      
      this.submitting = true;
      try {
        const response = await fetch(`${API_BASE_URL}/books/${this.deleteBook.id}`, {
          method: 'DELETE'
        });
        
        const result = await this.handleResponse(response);
        
        if (result.success) {
          this.closeDeleteModal();
          await this.loadBooks();
        }
      } catch (error) {
        console.error('删除图书失败:', error);
        this.showMessage('连接后端服务器失败，请确保后端服务已启动', 'error');
      } finally {
        this.submitting = false;
      }
    }
  }
}).mount('#app');
