// src/extension.ts
import * as vscode from 'vscode';

/* ---------- STYLES ---------- */

interface CommentStyle {
   symbol: string;
   color: string;
}

const commentStyles: CommentStyle[] = [
   { symbol: '?', color: '#449eda' },
   { symbol: '*', color: '#34c06e' },
   { symbol: '!', color: '#ce5d50' },
   { symbol: '@', color: '#ccad31' },
   { symbol: '$', color: '#b375cc' },
   { symbol: '&', color: '#b16127' },
   { symbol: '#', color: '#e67f59' },
   { symbol: '%', color: '#a9d676' },
   { symbol: '~', color: '#db89c7' },
   { symbol: '`', color: '#5f66cc' },
   { symbol: '^', color: '#41b48e' }
];

const extraStyles: Record<string, vscode.DecorationRenderOptions> = {
   todo: { color: '#e2ca6b', fontWeight: 'bold' },
   md_bold: { color: '#d19a66', fontWeight: 'bold' },
   md_italic: { color: '#bc78bb', fontStyle: 'italic' },
   md_code: { color: '#94c379' }
};

/* One regex for every inline token, so two matches can never overlap. */
const inlineWithMarkdown = /(`[^`]+`)|(\*\*(?!\s).+?(?<!\s)\*\*)|(\*(?![\s*])(?:[^*]*?[^\s*])?\*(?!\*))|(\bTODO:)/gi;
const inlineTodoOnly = /\bTODO:/gi;

const doxygenTag = /^[@\\](param|returns?|brief|file|author|date|version|class|struct|enum|var|def|typedef|see|note|warning|deprecated|throws?|exception|pre|post|invariant|code|endcode|example|since|todo|bug|test|namespace)\b/;

/* ---------- LANGUAGE SYNTAX ---------- */

interface LanguageSyntax {
   line?: string[];
   block?: [start: string, end: string][];
   quotes?: string;          // strings that end at the end of the line
   multiline?: string[];     // strings that can span lines
   charLiterals?: boolean;   // ' is a char literal or lifetime, not a string
   regexLiterals?: boolean;
   spaceBeforeLine?: boolean; // shell: $# and ${#x} are not comments
}

const cBlock: [string, string][] = [['/*', '*/']];
const js: LanguageSyntax = { line: ['//'], block: cBlock, quotes: `"'`, multiline: ['`'], regexLiterals: true };
const cLike: LanguageSyntax = { line: ['//'], block: cBlock, quotes: '"', charLiterals: true };
const asm: LanguageSyntax = { line: [';'], quotes: `"'` };
const hash: LanguageSyntax = { line: ['#'], quotes: `"'` };

const languages: Record<string, LanguageSyntax> = {
   javascript: js, typescript: js, javascriptreact: js, typescriptreact: js,
   c: cLike, cpp: cLike, csharp: cLike, java: cLike, rust: cLike, odin: cLike,
   zig: { ...cLike, block: undefined },
   cobalt: { ...cLike, line: ['///%', '///', '//'] },
   go: { ...cLike, multiline: ['`'] },
   dart: { line: ['//'], block: cBlock, quotes: `"'`, multiline: ['"""', "'''"] },
   groovy: { line: ['//'], block: cBlock, quotes: `"'`, multiline: ['"""', "'''"] },
   php: { line: ['//'], block: [...cBlock, ['<!--', '-->']], quotes: `"'` },
   python: { ...hash, multiline: ['"""', "'''"] },
   shellscript: { ...hash, spaceBeforeLine: true },
   powershell: { ...hash, block: [['<#', '#>']] },
   cmake: { line: ['#'], quotes: '"' },
   lua: { line: ['--'], block: [['--[[', ']]']], quotes: `"'` },
   sql: { line: ['--'], block: cBlock, quotes: `"'` },
   asm, nasm: asm,
   llvm: { line: [';'], quotes: '"' },
   gas: { line: ['#', ';'], quotes: '"' },
   jsonc: { line: ['//'], block: cBlock, quotes: '"' },
   html: { block: [['<!--', '-->']] },
   css: { block: cBlock, quotes: `"'` },
   plaintext: { line: ['# -'] }
};

/* ---------- SCANNER (no vscode calls, so it is easy to test) ---------- */

/** The inside of one comment on one line: columns [start, end). */
export interface Segment {
   line: number;
   start: number;
   end: number;
   longToken?: boolean; // e.g. /// in Cobalt
}

/** Returns the column just past the closing delimiter, or -1. */
function findClose(text: string, delim: string, from: number): number {
   for (let i = from; i < text.length; i++) {
      if (text[i] === '\\') { i++; continue; }
      if (text.startsWith(delim, i)) { return i + delim.length; }
   }
   return -1;
}

export function scanComments(lines: string[], syntax: LanguageSyntax): Segment[] {
   const segments: Segment[] = [];
   let block: { end: string; doc: boolean } | undefined;
   let openString: string | undefined;

   lines.forEach((text, line) => {
      let i = 0;
      while (i < text.length) {
         if (block) {
            const close = text.indexOf(block.end, i);
            const end = close === -1 ? text.length : close;
            if (!block.doc && end > i) { segments.push({ line, start: i, end }); }
            if (close === -1) { return; }
            i = close + block.end.length;
            block = undefined;
            continue;
         }

         if (openString) {
            const close = findClose(text, openString, i);
            if (close === -1) { return; }
            i = close;
            openString = undefined;
            continue;
         }

         // Block openers first: Lua's --[[ also starts with the line token --
         const opener = syntax.block?.find(([start]) => text.startsWith(start, i));
         if (opener) {
            const [start, end] = opener;
            i += start.length;
            // /** and /*! are Doxygen blocks, but /**/ is just empty
            const doc = start === '/*' && (text[i] === '*' || text[i] === '!') && text[i + 1] !== '/';
            block = { end, doc };
            continue;
         }

         const token = syntax.line?.find(t => text.startsWith(t, i));
         if (token && (!syntax.spaceBeforeLine || i === 0 || /[\s;]/.test(text[i - 1]))) {
            segments.push({ line, start: i + token.length, end: text.length, longToken: token.length > 2 });
            return;
         }

         const multi = syntax.multiline?.find(d => text.startsWith(d, i));
         if (multi) {
            openString = multi;
            i += multi.length;
            continue;
         }

         const ch = text[i];
         if (syntax.quotes?.includes(ch)) {
            const close = findClose(text, ch, i + 1);
            i = close === -1 ? text.length : close;
            continue;
         }

         if (syntax.charLiterals && ch === "'") {
            const literal = /^'(\\[^']+|[^'\\])'/.exec(text.slice(i));
            i += literal ? literal[0].length : 1;
            continue;
         }

         // A / after an operator starts a regex, e.g. /['"]/
         if (syntax.regexLiterals && ch === '/' && /(^|[=(:,;[!&|?{}]|\breturn)\s*$/.test(text.slice(0, i))) {
            const regex = /^\/(\\.|\[(\\.|[^\]\\])*\]|[^/\\[])+\//.exec(text.slice(i));
            if (regex) { i += regex[0].length; continue; }
         }

         i++;
      }
   });

   return segments;
}

export interface Highlight {
   key: string;
   line: number;
   start: number;
   end: number;
}

export function highlight(lines: string[], segment: Segment, markdown: boolean): Highlight[] {
   const { line, start, end } = segment;
   const body = lines[line].slice(start, end);
   const trimmed = body.trimStart();
   const result: Highlight[] = [];
   const add = (key: string, from: number, to: number) => {
      if (to > from) { result.push({ key, line, start: start + from, end: start + to }); }
   };

   const style = doxygenTag.test(trimmed) ? undefined : commentStyles.find(s => trimmed.startsWith(s.symbol));
   const useMarkdown = markdown && (segment.longToken || /^[^a-zA-Z0-9\s]/.test(trimmed));

   let cursor = 0;
   for (const match of body.matchAll(useMarkdown ? inlineWithMarkdown : inlineTodoOnly)) {
      const from = match.index;
      const to = from + match[0].length;
      if (style) { add(style.symbol, cursor, from); }
      cursor = to;

      if (!useMarkdown || match[4]) { add('todo', from, to); }
      else if (match[1]) { add('md_code', from, to); }
      else if (match[2]) { add('md_bold', from + 2, to - 2); }
      else { add('md_italic', from + 1, to - 1); }
   }
   if (style) { add(style.symbol, cursor, body.length); }

   return result;
}

/* ---------- ACTIVATE ---------- */

export function activate(context: vscode.ExtensionContext) {
   const decorations = new Map<string, vscode.TextEditorDecorationType>();
   const create = (key: string, options: vscode.DecorationRenderOptions) => {
      const type = vscode.window.createTextEditorDecorationType(options);
      decorations.set(key, type);
      context.subscriptions.push(type); // disposed with the extension
   };
   // No fontWeight here, so normal text keeps the user's editor.fontWeight
   commentStyles.forEach(s => create(s.symbol, { color: s.color }));
   Object.entries(extraStyles).forEach(([key, options]) => create(key, options));

   const setting = (key: string) =>
      vscode.workspace.getConfiguration().get<boolean>(`styledComments.${key}`, true);

   function decorate(editor: vscode.TextEditor) {
      const ranges = new Map<string, vscode.Range[]>();
      const { document } = editor;
      const syntax = languages[document.languageId];

      if (syntax && setting('enabled')) {
         const markdown = setting('markdownHighlights');
         const lines = Array.from({ length: document.lineCount }, (_, i) => document.lineAt(i).text);
         for (const segment of scanComments(lines, syntax)) {
            for (const h of highlight(lines, segment, markdown)) {
               const list = ranges.get(h.key) ?? [];
               list.push(new vscode.Range(new vscode.Position(h.line, h.start), new vscode.Position(h.line, h.end)));
               ranges.set(h.key, list);
            }
         }
      }

      // Always set every type, so stale colors are cleared (disable, language change)
      decorations.forEach((type, key) => editor.setDecorations(type, ranges.get(key) ?? []));
   }

   let timer: NodeJS.Timeout | undefined;
   const update = () => vscode.window.visibleTextEditors.forEach(decorate);
   const scheduleUpdate = () => {
      clearTimeout(timer);
      timer = setTimeout(update, 150);
   };

   const setEnabled = (value: boolean) =>
      vscode.workspace.getConfiguration().update('styledComments.enabled', value, vscode.ConfigurationTarget.Global);

   context.subscriptions.push(
      { dispose: () => clearTimeout(timer) },
      vscode.commands.registerCommand('styledComments.enable', () => setEnabled(true)),
      vscode.commands.registerCommand('styledComments.disable', () => setEnabled(false)),
      vscode.workspace.onDidChangeConfiguration(e => {
         if (e.affectsConfiguration('styledComments')) { update(); }
      }),
      vscode.workspace.onDidChangeTextDocument(e => {
         if (vscode.window.visibleTextEditors.some(ed => ed.document === e.document)) { scheduleUpdate(); }
      }),
      vscode.workspace.onDidOpenTextDocument(scheduleUpdate), // also fires on language change
      vscode.window.onDidChangeVisibleTextEditors(scheduleUpdate),
      vscode.window.onDidChangeActiveTextEditor(scheduleUpdate)
   );

   scheduleUpdate();
}

export function deactivate() { }
