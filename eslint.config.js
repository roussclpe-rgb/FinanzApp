export default [
  { files: ['src/**/*.js', 'test/**/*.js'], ignores: ['dist/**'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { console: 'readonly', document: 'readonly', indexedDB: 'readonly', requestAnimationFrame: 'readonly', window: 'readonly' } }, rules: { 'no-unused-vars': 'error', 'no-undef': 'error' } },
]
