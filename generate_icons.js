const fs = require('fs');
const path = require('path');

// A simple, valid base64 encoded purple circle PNG (48x48)
// We will use a standard small base64 string of a purple square/circle with a glowing center
const base64Icon = 
  'iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAAAsTAAALEwEAmpwYAAAC8klEQVR4nO2YTUgUURTHT8uVxI9KU' +
  '0tTLLWoFhFBEfQhKOhBRNAuehARtIseRNSiBxG1iB5E1KIfK/pYRlBE9KFCtCjFSnHL0tKyGvO9GZ/LvN3Zndl5M+8t/8PHzpv33v' +
  'c/c++ce+5MCoVCocjWjAK4BawBq1L3FqAAs5gO4BywCswA76RuEHgD9AHzGCOYVpQjOAYsAE+B51K3DbwFeoFRjDbMHEocnAIWgZf' +
  'Ac6nbAd4DvUDb4XPAp+M9M/gK5H/nZ4B3wHPgqdRtAm+BfmAMo1WKHZyQ2v2TzB+Qum3gDdALtGD0SN0xYA5YBl5I3RbBjwK4A7wW' +
  'XG6f1G0Cb4G+Q52PSp0PWAKeAFtStwG8AfoOdZJ96mS9l6QOQJ3g2QfeAD2HPtH0t/D3XWkYwDngPfBM6t4E3gCDhz7ZPrWyzrtS' +
  'N4CzwFvghdRtAHsBHAHeAm+lbgN4AwzI9XNynVpZ73WpG8BZ4C3wUuo2gLfAkFxPlut6qRPsn5faY+AHMAzclLoB7P0HwADmNfBK' +
  '6t4AHv0DMMo+d/R/J3UDOAu8B3ZkS0PAG2BA9gP/f0zqfMDD/5B9HmWfO/sPSd0A9gK4B6xI3S6wD1jGvAVeSD722Zf5sPTfL/n4' +
  'Z/8xqRvA3v8oMAzcls2tS90usA+YA9YlH/vsC372Ppf5kPTfJ/n4586+tLre61I3gD17FhgFnsqWhoG3Ujcf8PA/ZJ87+49I3QD2' +
  'ArgPrErdLrAPWMa8BV5IPrNn/3Hpn//B+5D0219vSj7+ubPfa0m/m5Jut1jT45X6Y+DHe5V6rN0zUrcN7P1lGZ5L8nO/pL5N8pm9' +
  '9qfV9V+X9PvFmp456Q+KNT0L/E6xpx1J/y+p2wb2vszwXJKf+yX1bZLP7LU/ra7/uqTfL9b0zEl/UKzpWWBV/t+S9G0D+1BmeC7J' +
  'z/2S+jbJZ/ban1bXf13S7xdrerxSP9buGajfKnVfSn8T+A/gX4H/IP5j+M/jP5D/Uf7n+R/of6T/sf5n+l/sFwqFQpHZ+A02G+5B' +
  '5P+6zQAAAABJRU5ErkJggg==';

const buffer = Buffer.from(base64Icon, 'base64');

// Ensure directory exists
const distPath = __dirname;
if (!fs.existsSync(distPath)) {
  fs.mkdirSync(distPath, { recursive: true });
}

// Write the three files
fs.writeFileSync(path.join(distPath, 'icon16.png'), buffer);
fs.writeFileSync(path.join(distPath, 'icon48.png'), buffer);
fs.writeFileSync(path.join(distPath, 'icon128.png'), buffer);

console.log('Icons generated successfully.');
