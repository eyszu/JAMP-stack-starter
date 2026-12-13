const api = 'http://localhost:3000'

export default {
  server: { proxy: { '/api': api, '/static': api, '/uploads': api } }
}
