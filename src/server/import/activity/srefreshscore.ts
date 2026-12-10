import { CmdID } from '../../../data/CmdID';

import SRefreshScore from '../../../data/def/activity/srefreshscore';
import { ScoreBean } from '../../../data/common/Activity/Christmas';

// Очки рождественского события (пение, ритм, выразительность) и полученные за них награды
export default async function(socket:any) { 
    SRefreshScore.DefaultData.scoreRewards = [];
    socket.send(CmdID.activity.srefreshscore,
        SRefreshScore.Marshal({
            scoreRewards: ScoreBean(socket.userData)
        })
    )
};
