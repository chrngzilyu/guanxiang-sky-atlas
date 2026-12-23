import { createApp } from 'vue'
import { createPinia } from 'pinia'
import SkyExperience from './components/SkyExperience.vue'
import './styles.css'

createApp(SkyExperience).use(createPinia()).mount('#app')
