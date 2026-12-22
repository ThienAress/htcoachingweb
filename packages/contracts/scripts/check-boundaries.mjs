import { readFileSync, readdirSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const platformGlobals = new Set([
  "window", "document", "navigator", "localStorage", "sessionStorage", "fetch", "XMLHttpRequest",
  "HTMLElement", "FormData", "FileReader", "WebSocket", "URL", "Blob", "console", "crypto",
  "globalThis", "global", "process", "Buffer", "require", "module", "__dirname", "__filename",
  "setTimeout", "setInterval", "NodeJS",
]);

export function checkSource(root, file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const violations = [];
  const report = (node, subject) => {
    const { line } = tree.getLineAndCharacterOfPosition(node.getStart(tree));
    violations.push(`${relative(root, file)}:${line} — ${subject}`);
  };

  function checkImport(specifier, node) {
    if (!specifier || !ts.isStringLiteralLike(specifier)) {
      return report(node, "Đường dẫn import phải là chuỗi cố định");
    }
    const name = specifier.text;
    if (name === "zod") return;
    const target = relative(root, resolve(dirname(file), name));
    if (!name.startsWith(".") || isAbsolute(target) || target.startsWith("..") || name.includes("node_modules")) {
      report(node, "Import ngoài gói: " + name);
    }
  }

  function visit(node) {
    if (ts.isImportDeclaration(node) || (ts.isExportDeclaration(node) && node.moduleSpecifier)) {
      checkImport(node.moduleSpecifier, node);
    } else if (ts.isImportTypeNode(node)) {
      checkImport(node.argument.literal, node);
    } else if (ts.isExternalModuleReference(node)) {
      checkImport(node.expression, node);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      checkImport(node.arguments[0], node);
    } else if (ts.isIdentifier(node) && platformGlobals.has(node.text)) {
      const parent = node.parent;
      const property = ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent)
        || ts.isPropertySignature(parent);
      if (!property || parent.name !== node) report(node, "API phụ thuộc nền tảng: " + node.text);
    }
    ts.forEachChild(node, visit);
  }

  if (tree.typeReferenceDirectives.length || tree.libReferenceDirectives.length || tree.referencedFiles.length) {
    report(tree, "Không dùng chỉ thị reference");
  }
  visit(tree);
  return violations;
}

function scan(root) {
  const violations = [];
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    const file = resolve(entry.parentPath, entry.name);
    if (entry.isSymbolicLink()) violations.push("Không dùng liên kết tượng trưng: " + file);
    if (entry.isFile() && /\.[cm]?[jt]sx?$/.test(file)) {
      violations.push(...checkSource(root, file, readFileSync(file, "utf8")));
    }
  }
  return violations;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = scan(fileURLToPath(new URL("../src/", import.meta.url)));
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  }
}
