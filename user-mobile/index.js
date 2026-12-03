import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';

AppRegistry.registerComponent(appName, () => App);
// Fallback for standard launchers expecting 'main'
AppRegistry.registerComponent('main', () => App);
