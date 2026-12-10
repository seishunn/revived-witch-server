// Intangible Barrier: открыт ли режим и сколько до конца недели (data/common/Activity/Tower.ts)
export default async function(socket: any) {
    require('../../../data/common/Activity/Tower').SendOpen(socket, 'srequestrougetoweropen');
}
