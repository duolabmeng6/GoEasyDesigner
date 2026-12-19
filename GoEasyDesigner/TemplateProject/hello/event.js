import {Call, Dialogs} from '@wailsio/runtime'
import {__load_data} from './__load_data'

export function BindWindowEvent() {
    const c = __load_data()
    const comps = c.comps
    let 次数 = 0

    c.问好按钮被单击 = async function () {
        const 时间 = await Call.ByName('main.App.E获取系统时间')
        次数 += 1
        comps.状态.text = `第 ${次数} 次问好  ·  ${时间}`
        await Dialogs.Info({Title: '提示', Message: '祖国 你好'})
    }

    //Don't delete the event function flag
}
