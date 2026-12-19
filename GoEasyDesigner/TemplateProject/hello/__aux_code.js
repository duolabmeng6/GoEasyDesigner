import designData from './design.json'

export default function __aux_code() {
    return {
        Win: designData[0],
        ["标题"]: designData[0].childComponents[0],
        ["说明"]: designData[0].childComponents[1],
        ["问好按钮"]: designData[0].childComponents[2],
        ["状态"]: designData[0].childComponents[3]
    }
}
