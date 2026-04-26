const { createApp } = Vue;

const API_BASE_URL = 'http://localhost:3000/api';
const DEBOUNCE_DELAY = 300;

function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

createApp({
  data() {
    return {
      books: [],
      
      loadingStates: {
        list: false,
        search: false,
        add: false,
        update: false,
        delete: false
      },
      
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
      deleteBook: null,
      
      abortControllers: {
        list: null,
        search: null,
        add: null,
        update: null,
        delete: null
      },
      
      searchTimer: null
    };
  },
  
  computed: {
    isLoading() {
      return this.loadingStates.list || this.loadingStates.search;
    },
    
    isSubmitting() {
      return this.loadingStates.add || this.loadingStates.update || this.loadingStates.delete;
    }
  },
  
  beforeUnmount() {
    this.cleanupAllControllers();
    if (this.messageTimeout) {
      clearTimeout(this.messageTimeout);
    }
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
  },
  
  mounted() {
    this.loadBooks();
  },
  
  methods: {
    cleanupController(type) {
      if (this.abortControllers[type]) {
        this.abortControllers[type].abort();
        this.abortControllers[type] = null;
      }
    },
    
    cleanupAllControllers() {
      Object.keys(this.abortControllers).forEach(type => {
        this.cleanupController(type);
      });
    },
    
    createAbortController(type) {
      this.cleanupController(type);
      this.abortControllers[type] = new AbortController();
      return this.abortControllers[type].signal;
    },
    
    setLoading(type, value) {
      if (this.loadingStates.hasOwnProperty(type)) {
        this.loadingStates[type] = value;
      }
    },
    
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
    
    handleRequestError(error, operation) {
      if (error.name === 'AbortError') {
        console.log(`${operation} 请求已取消`);
        return;
      }
      
      console.error(`${operation} 失败:`, error);
      
      if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
        this.showMessage('连接后端服务器失败，请确保后端服务已启动 (http://localhost:3000)', 'error');
      } else if (error.status === 429) {
        this.showMessage('请求过于频繁，请稍后再试', 'warning');
      } else {
        this.showMessage(`${operation}失败：${error.message || '未知错误'}`, 'error');
      }
    },
    
    async loadBooks() {
      if (this.loadingStates.list) return;
      
      this.setLoading('list', true);
      const signal = this.createAbortController('list');
      
      try {
        const response = await fetch(`${API_BASE_URL}/books`, {
          signal,
          headers: {
            'Content-Type': 'application/json'
          }
        });
        
        const result = await this.handleResponse(response);
        
        if (result.success) {
          this.books = result.data || [];
          this.searchKeyword = '';
        }
      } catch (error) {
        this.handleRequestError(error, '加载图书列表');
      } finally {
        this.setLoading('list', false);
      }
    },
    
    async searchBooks() {
      if (!this.searchKeyword.trim()) {
        this.showMessage('请输入搜索关键词', 'warning');
        return;
      }
      
      if (this.searchTimer) {
        clearTimeout(this.searchTimer);
      }
      
      this.searchTimer = setTimeout(async () => {
        if (this.loadingStates.search) return;
        
        this.setLoading('search', true);
        const signal = this.createAbortController('search');
        
        try {
          const response = await fetch(
            `${API_BASE_URL}/books/search?keyword=${encodeURIComponent(this.searchKeyword.trim())}`,
            {
              signal,
              headers: {
                'Content-Type': 'application/json'
              }
            }
          );
          
          const result = await this.handleResponse(response);
          
          if (result.success) {
            this.books = result.data || [];
          }
        } catch (error) {
          this.handleRequestError(error, '搜索图书');
        } finally {
          this.setLoading('search', false);
        }
      }, DEBOUNCE_DELAY);
    },
    
    async addBook() {
      if (this.loadingStates.add || this.isSubmitting) return;
      
      if (!this.newBook.title || !this.newBook.title.trim()) {
        this.showMessage('请输入书名', 'warning');
        return;
      }
      if (!this.newBook.author || !this.newBook.author.trim()) {
        this.showMessage('请输入作者', 'warning');
        return;
      }
      if (!this.newBook.isbn || !this.newBook.isbn.trim()) {
        this.showMessage('请输入ISBN', 'warning');
        return;
      }
      
      this.setLoading('add', true);
      const signal = this.createAbortController('add');
      
      try {
        const response = await fetch(`${API_BASE_URL}/books`, {
          method: 'POST',
          signal,
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            title: this.newBook.title,
            author: this.newBook.author,
            isbn: this.newBook.isbn,
            publishedDate: this.newBook.publishedDate || null
          })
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
        this.handleRequestError(error, '添加图书');
      } finally {
        this.setLoading('add', false);
      }
    },
    
    openEditModal(book) {
      if (this.isSubmitting) return;
      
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
      if (this.loadingStates.update || this.isSubmitting || !this.editBook.id) return;
      
      if (!this.editBook.title || !this.editBook.title.trim()) {
        this.showMessage('请输入书名', 'warning');
        return;
      }
      if (!this.editBook.author || !this.editBook.author.trim()) {
        this.showMessage('请输入作者', 'warning');
        return;
      }
      if (!this.editBook.isbn || !this.editBook.isbn.trim()) {
        this.showMessage('请输入ISBN', 'warning');
        return;
      }
      
      this.setLoading('update', true);
      const signal = this.createAbortController('update');
      
      try {
        const response = await fetch(`${API_BASE_URL}/books/${this.editBook.id}`, {
          method: 'PUT',
          signal,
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
        this.handleRequestError(error, '更新图书');
      } finally {
        this.setLoading('update', false);
      }
    },
    
    confirmDelete(book) {
      if (this.isSubmitting) return;
      
      this.deleteBook = book;
      this.showDeleteModal = true;
    },
    
    closeDeleteModal() {
      this.showDeleteModal = false;
      this.deleteBook = null;
    },
    
    async deleteBook() {
      if (this.loadingStates.delete || this.isSubmitting || !this.deleteBook) return;
      
      this.setLoading('delete', true);
      const signal = this.createAbortController('delete');
      
      try {
        const response = await fetch(`${API_BASE_URL}/books/${this.deleteBook.id}`, {
          method: 'DELETE',
          signal,
          headers: {
            'Content-Type': 'application/json'
          }
        });
        
        const result = await this.handleResponse(response);
        
        if (result.success) {
          this.closeDeleteModal();
          await this.loadBooks();
        }
      } catch (error) {
        this.handleRequestError(error, '删除图书');
      } finally {
        this.setLoading('delete', false);
      }
    }
  }
}).mount('#app');
