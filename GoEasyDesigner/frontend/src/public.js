const parseDimension = (value) => {
    //检查是否包含 vw vh % 等单位
    if (typeof value === 'string') {
        if(value === "inherit" || value === "auto"){
            return value;
        }
        if(value.includes('v') || value.includes('%')){
            return value;
        }
    }
    return `${parseInt(value)}px`;
};

const getItemStyle = (item) => {
    const style = {
        top: parseDimension(item.top),
        left: parseDimension(item.left),
        width: parseDimension(item.width),
        height: parseDimension(item.height),
        border: item.border,
        background: item.background,
        zIndex: item.zIndex,
        color: item.corlor,
    };

    return style;
};

const getItemStyle2 = (item) => {
    // console.log("??");
    let style = {
        top: parseDimension(item.top),
        left: parseDimension(item.left),
        width: parseDimension(item.width),
        height: parseDimension(item.height),
    };
    // const element窗口 = document.getElementById("窗口");
    // if (element窗口) {
    //     const rect = element窗口.getBoundingClientRect();
    //     // style.top = parseInt(style.top) + rect.top + "px";
    //     // style.left = parseInt(style.left) + rect.left + "px";
    // }

    const designer = document.getElementById("designer");
    let rect_designer = {}
    if (designer) {
        rect_designer = designer.getBoundingClientRect();
    } else {
        return style
    }

    const element = document.querySelector(`[data-id="${item.data_id}"]`);
    if (element) {
        //获取元素在浏览器中的绝对位置
        const rect = element.getBoundingClientRect();
        style.top = `${rect.top - rect_designer.top}px`;
        style.left = `${rect.left - rect_designer.left}px`;
        style.width = `${rect.width}px`;
        style.height = `${rect.height}px`;
    } else {
        style.display = "none"
        return style;
    }
    if (style.top == "0px" && style.left == "0px" && style.width == "0px" && style.height == "0px") {
        style.display = "none"
        return style;
    }
    style.display = "block"

    return style;
};
const getItemStyleShape = (item) => {
    const style = {
        top: parseDimension(item.top),
        left: parseDimension(item.left),
        right: parseDimension(item.right),
        bottom: parseDimension(item.bottom),
        width: parseDimension(item.width),
        height: parseDimension(item.height),
        border: item.border,
        background: item.background,
        zIndex: item.zIndex,
        position: 'absolute',
        overflowY: item.overflowY || 'visible',
        overflowX: item.overflowX || 'visible'
    };



    if (item.position !== undefined) {
        style.position = item.position;
    }
    if (item.图片 !== undefined) {
        if (item.backgroundSize !== undefined) {
            style.backgroundSize = '100% 100%';
        }
        if (item.backgroundRepeat !== undefined) {
            style.backgroundRepeat = 'no-repeat';
        }
        if (item.backgroundPosition !== undefined) {
            style.backgroundPosition = 'center';
        }
        if (item.backgroundAttachment !== undefined) {
            style.backgroundAttachment = 'scroll';
        }
        style.backgroundImage = `url(${item.图片})`;
        style.backgroundSize = item.backgroundSize
        style.backgroundRepeat = item.backgroundRepeat
        style.backgroundPosition = item.backgroundPosition
        style.backgroundAttachment = item.backgroundAttachment
    }
    if (item.fontSize !== undefined) {
        item.fontSize = item.fontSize || 12;
    }

    return style;
};

export {getItemStyle, getItemStyle2, getItemStyleShape}
