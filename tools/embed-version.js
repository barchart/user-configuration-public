import fs from 'node:fs';
import path from 'node:path';

const packageDirectory = path.resolve(import.meta.dirname, '..', 'packages', 'sdk-js');

function getVersionFromPackage() {
	return JSON.parse(fs.readFileSync(path.resolve(packageDirectory, 'package.json'), 'utf8')).version;
}

function replaceInFile(file, pattern, replacement) {
	const resolved = path.resolve(packageDirectory, file);
	const original = fs.readFileSync(resolved, 'utf8');

	if (!pattern.test(original)) {
		throw new Error(`Unable to find the embedded version in ${resolved}.`);
	}

	const updated = original.replace(pattern, replacement);

	if (updated !== original) {
		fs.writeFileSync(resolved, updated);
	}
}

const version = getVersionFromPackage();

replaceInFile('lib/index.js', /(^const version = ')[^'\n]+(';)$/m, '$1' + version + '$2');
