module.exports = {
  root: true, // Add this to ensure ESLint stops looking for configs in parent directories
  env: {
    es6: true,
    node: true,
  },
  parserOptions: {
    ecmaVersion: 2018, // This is fine
  },
  extends: [
    "eslint:recommended",
    "google",
  ],
  rules: {
    // Firebase specific global variables
    "no-restricted-globals": ["error", "firebase", "XMLHttpRequest"], // Keep this, but ensure 'firebase' and 'XMLHttpRequest' are restricted

    // Rules to fix your common errors:
    "no-unused-vars": "off", // Ignores unused variables like 'onRequest' and 'logger'
    "linebreak-style": ["error", "windows"], // Crucial for Windows (CRLF) line endings
    "quotes": ["error", "double", {"allowTemplateLiterals": true}], // This rule is fine, ensure your strings are double quotes
    "indent": ["error", 2, { "SwitchCase": 1 }], // Enforces 2-space indentation with correct SwitchCase handling
    "max-len": ["warn", { "code": 100, "ignoreUrls": true }], // Changes max-len to a warning and increases limit to 100 characters. 'ignoreUrls' is useful for long URLs.
    "object-curly-spacing": "off", // Don't enforce spaces inside curly braces (e.g., { foo })
    "padded-blocks": "off", // Don't enforce blank lines padding blocks (e.g., function() { \n // code \n })
    "eol-last": "off", // Don't require a newline at the end of files
    "no-trailing-spaces": "error", // <<< ADDED: Explicitly enforce no trailing spaces as it was causing an issue

    // Existing rules from your file, keeping them:
    "prefer-arrow-callback": "error",
  },
  overrides: [
    {
      files: ["**/*.spec.*"],
      env: {
        mocha: true,
      },
      rules: {},
    },
  ],
  globals: {},
};