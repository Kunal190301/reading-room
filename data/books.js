// The Reading Room — sample seed catalogue. Replace these with your own books.
// status: "read" -> genre shelves, "reading" -> the reading table, "unread" -> the Yet-to-be-Read cabinet.
// Book ids used by data/ideas.js are the title in lower-case-with-dashes.
// Edits made inside the room are saved in the browser; use "Export ledger" to back them up.

window.GENRES = [
  { id: "mystery",     name: "Mystery, Crime & Thrillers" },
  { id: "speculative", name: "Speculative Fiction" },
  { id: "literary",    name: "Literary Fiction & Classics" },
  { id: "philosophy",  name: "Philosophy" },
  { id: "humankind",   name: "Science & Humankind" },
  { id: "business",    name: "Business & Money" },
  { id: "self",        name: "Self-Improvement" },
  { id: "design",      name: "Design & the Mind" },
];

window.SEED_BOOKS = [
  // Mystery, Crime & Thrillers
  { title: "The Hound of the Baskervilles", author: "Arthur Conan Doyle", genre: "mystery", status: "read" },
  { title: "A Study in Scarlet", author: "Arthur Conan Doyle", genre: "mystery", status: "read" },
  { title: "The Moonstone", author: "Wilkie Collins", genre: "mystery", status: "read" },
  { title: "The Woman in White", author: "Wilkie Collins", genre: "mystery", status: "read" },
  { title: "The Thirty-Nine Steps", author: "John Buchan", genre: "mystery", status: "read" },
  { title: "The Big Sleep", author: "Raymond Chandler", genre: "mystery", status: "unread" },

  // Speculative Fiction
  { title: "Frankenstein", author: "Mary Shelley", genre: "speculative", status: "read" },
  { title: "The Time Machine", author: "H. G. Wells", genre: "speculative", status: "read" },
  { title: "The War of the Worlds", author: "H. G. Wells", genre: "speculative", status: "read" },
  { title: "Brave New World", author: "Aldous Huxley", genre: "speculative", status: "reading" },
  { title: "Fahrenheit 451", author: "Ray Bradbury", genre: "speculative", status: "unread" },

  // Literary Fiction & Classics
  { title: "Jane Eyre", author: "Charlotte Brontë", genre: "literary", status: "read" },
  { title: "Wuthering Heights", author: "Emily Brontë", genre: "literary", status: "read" },
  { title: "Great Expectations", author: "Charles Dickens", genre: "literary", status: "read" },
  { title: "Crime and Punishment", author: "Fyodor Dostoevsky", genre: "literary", status: "read" },
  { title: "The Great Gatsby", author: "F. Scott Fitzgerald", genre: "literary", status: "read" },
  { title: "Moby-Dick", author: "Herman Melville", genre: "literary", status: "unread" },
  { title: "Middlemarch", author: "George Eliot", genre: "literary", status: "unread" },

  // Philosophy
  { title: "The Republic", author: "Plato", genre: "philosophy", status: "read" },
  { title: "Letters from a Stoic", author: "Seneca", genre: "philosophy", status: "read" },
  { title: "Walden", author: "Henry David Thoreau", genre: "philosophy", status: "read" },
  { title: "Thus Spoke Zarathustra", author: "Friedrich Nietzsche", genre: "philosophy", status: "unread" },

  // Science & Humankind
  { title: "On the Origin of Species", author: "Charles Darwin", genre: "humankind", status: "read" },
  { title: "Cosmos", author: "Carl Sagan", genre: "humankind", status: "read" },
  { title: "Silent Spring", author: "Rachel Carson", genre: "humankind", status: "read" },
  { title: "The Selfish Gene", author: "Richard Dawkins", genre: "humankind", status: "unread" },

  // Business & Money
  { title: "The Art of War", author: "Sun Tzu", genre: "business", status: "read" },
  { title: "The Richest Man in Babylon", author: "George S. Clason", genre: "business", status: "read" },
  { title: "The Wealth of Nations", author: "Adam Smith", genre: "business", status: "unread" },

  // Self-Improvement
  { title: "As a Man Thinketh", author: "James Allen", genre: "self", status: "read" },
  { title: "Self-Reliance", author: "Ralph Waldo Emerson", genre: "self", status: "read" },
  { title: "How to Win Friends and Influence People", author: "Dale Carnegie", genre: "self", status: "unread" },

  // Design & the Mind
  { title: "The Interpretation of Dreams", author: "Sigmund Freud", genre: "design", status: "read" },
  { title: "Thinking, Fast and Slow", author: "Daniel Kahneman", genre: "design", status: "reading" },
];
