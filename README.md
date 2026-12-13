<div align="center">

# 📋 Copy Text from Image

**Extract text from any image in seconds, right in your browser.**
Upload, drop, or paste a screenshot, and get editable, copy-ready text with OCR.

### 🌐 [copytextfromimage.vercel.app](https://copytextfromimage.vercel.app/)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Tesseract.js](https://img.shields.io/badge/OCR-Tesseract.js-green)

</div>

---

## 🔗 Official Website

The official website for this app is **<https://copytextfromimage.vercel.app/>**. Open it to use the app without installing anything.

## ✨ Features

- 🖼️ **Multiple ways to load an image**: upload a file, drag and drop, or paste a screenshot from the clipboard.
- 🔍 **Accurate OCR** powered by [Tesseract.js](https://github.com/naptha/tesseract.js), running in the browser.
- 🌍 **Multi-language recognition**: choose the language of the text in your image.
- 🎛️ **Image tools**: rotate the image and enhance contrast to improve recognition.
- ✏️ **Editable output**: fix mistakes directly in the extracted text.
- 🧹 **Clean Breaks**: merge broken line wraps into paragraphs, with undo.
- 📥 **One-click actions**: copy to the clipboard, download as `.txt`, or clear the text.
- 🕘 **History drawer**: re-open earlier extractions, saved locally in your browser.
- ⌨️ **Keyboard shortcuts** for a fast workflow.
- 🔒 **Private by design**: images are processed locally and aren't uploaded to a server for recognition.

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl / ⌘ + V` | Paste a screenshot or image from the clipboard |
| `Ctrl / ⌘ + O` | Open the file picker |
| `Ctrl / ⌘ + Enter` | Run text extraction |
| `Ctrl / ⌘ + Shift + C` | Copy extracted text |

## 🛠️ Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4
- **OCR:** Tesseract.js
- **Icons:** Lucide React
- **Server:** Express (dev server and static hosting)

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 18 or newer
- npm (or Bun)

### Installation

```bash
git clone https://github.com/zakariaho23/Copy-Text-from-Image-Website.git
cd Copy-Text-from-Image-Website
npm install
```

### Run in development

```bash
npm run dev
```

Then open the local URL printed in the terminal.

### Build for production

```bash
npm run build
```

### Type-check

```bash
npm run lint
```

## 📁 Project Structure

```
├── index.html
├── server.ts            # Express server
├── vite.config.ts
└── src/
    ├── App.tsx
    ├── components/      # TopBar, ImageWorkspace, OutputWorkbench, HistoryDrawer, ShortcutModal
    ├── config/          # OCR language options
    ├── services/        # OCR engine, image processing, text utils, history, clipboard
    └── types/
```

## 🤝 Contributing

Contributions, issues, and feature requests are welcome. Feel free to open an [issue](https://github.com/zakariaho23/Copy-Text-from-Image-Website/issues) or submit a pull request.

## 📄 License

Released under the ISC License.

---

<div align="center">

Made with ❤️ by [zakariaho23](https://github.com/zakariaho23) · [Visit the website](https://copytextfromimage.vercel.app/)

</div>
