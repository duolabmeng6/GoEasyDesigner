import {Application, Window} from '@wailsio/runtime'

export const Quit = Application.Quit
export const WindowMinimise = () => Window.Minimise()
export const WindowMaximise = () => Window.Maximise()
export const WindowUnmaximise = () => Window.UnMaximise()
export const WindowIsMaximised = () => Window.IsMaximised()
