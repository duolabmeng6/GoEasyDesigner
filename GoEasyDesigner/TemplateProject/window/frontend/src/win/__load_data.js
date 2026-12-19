import {defineStore} from 'pinia'
import __aux_code from './__aux_code'

export const __load_data = defineStore('window_data', {
    state: () => ({comps: __aux_code()})
})
