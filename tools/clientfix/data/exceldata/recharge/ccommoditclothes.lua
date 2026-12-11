local ccommoditclothes = {}

ccommoditclothes.Data = {
    [1] = {id = 1, TimeLimit = 0, OpenTime = [=[0]=], CloseTime = [=[0]=]},
    [2] = {id = 2, TimeLimit = 0, OpenTime = [=[0]=], CloseTime = [=[0]=]},
    [3] = {id = 3, TimeLimit = 0, OpenTime = [=[0]=], CloseTime = [=[0]=]},
    [4] = {id = 4, TimeLimit = 1, OpenTime = [=[2022-09-13 04:00:00]=], CloseTime = [=[2022-09-27 03:59:59]=]},
    [5] = {id = 5, TimeLimit = 1, OpenTime = [=[2021-01-14 04:00:00]=], CloseTime = [=[2021-11-18 04:00:00]=]},
    [6] = {id = 6, TimeLimit = 0, OpenTime = [=[0]=], CloseTime = [=[0]=]},
    [7] = {id = 7, TimeLimit = 1, OpenTime = [=[2022-05-10 04:00:00]=], CloseTime = [=[2022-05-31 04:00:00]=]},
    [8] = {id = 8, TimeLimit = 1, OpenTime = [=[2022-05-10 04:00:00]=], CloseTime = [=[2022-05-31 04:00:00]=]},
    [9] = {id = 9, TimeLimit = 1, OpenTime = [=[2022-05-10 04:00:00]=], CloseTime = [=[2022-05-31 04:00:00]=]},
    [10] = {id = 10, TimeLimit = 1, OpenTime = [=[2021-12-16 04:00:00]=], CloseTime = [=[2021-12-30 03:59:59]=]},
    [11] = {id = 11, TimeLimit = 1, OpenTime = [=[2021-12-30 04:00:00]=], CloseTime = [=[2022-01-11 03:59:59]=]},
    [12] = {id = 12, TimeLimit = 1, OpenTime = [=[2023-01-17 04:00:00]=], CloseTime = [=[2023-02-07 03:59:59]=]},
    [13] = {id = 13, TimeLimit = 1, OpenTime = [=[2024-02-14 03:00:00]=], CloseTime = [=[2023-03-07 03:59:59]=]},
    [14] = {id = 14, TimeLimit = 1, OpenTime = [=[2024-02-14 03:00:00]=], CloseTime = [=[2023-03-07 03:59:59]=]},
    [15] = {id = 15, TimeLimit = 1, OpenTime = [=[2022-03-08 04:00:00]=], CloseTime = [=[2022-03-22 03:59:59]=]},
    [16] = {id = 16, TimeLimit = 1, OpenTime = [=[2022-04-22 04:00:00]=], CloseTime = [=[2022-05-03 03:59:59]=]},
    [17] = {id = 17, TimeLimit = 1, OpenTime = [=[2022-06-21 04:00:00]=], CloseTime = [=[2022-07-05 03:59:59]=]},
    [18] = {id = 18, TimeLimit = 1, OpenTime = [=[2022-07-05 04:00:00]=], CloseTime = [=[2022-07-19 03:59:59]=]},
    [19] = {id = 19, TimeLimit = 1, OpenTime = [=[2022-08-30 04:00:00]=], CloseTime = [=[2022-09-13 03:59:59]=]},
    [20] = {id = 20, TimeLimit = 1, OpenTime = [=[2022-08-16 04:00:00]=], CloseTime = [=[2022-08-30 03:59:59]=]},
    [21] = {id = 21, TimeLimit = 1, OpenTime = [=[2022-09-27 03:00:00]=], CloseTime = [=[2022-10-11 03:59:59]=]},
    [22] = {id = 22, TimeLimit = 1, OpenTime = [=[2022-11-07 04:00:00]=], CloseTime = [=[2022-11-14 03:59:59]=]},
    [23] = {id = 23, TimeLimit = 1, OpenTime = [=[2022-09-27 03:00:00]=], CloseTime = [=[2022-10-11 03:59:59]=]},
    [24] = {id = 24, TimeLimit = 1, OpenTime = [=[2022-09-27 04:00:00]=], CloseTime = [=[2022-11-07 03:59:59]=]},
    [25] = {id = 25, TimeLimit = 1, OpenTime = [=[2022-11-22 03:00:00]=], CloseTime = [=[2022-12-06 03:59:59]=]},
    [26] = {id = 26, TimeLimit = 1, OpenTime = [=[2022-12-20 03:00:00]=], CloseTime = [=[2023-01-10 03:59:59]=]},
    [27] = {id = 27, TimeLimit = 1, OpenTime = [=[2022-12-20 03:00:00]=], CloseTime = [=[2023-01-10 03:59:59]=]},
    [28] = {id = 28, TimeLimit = 1, OpenTime = [=[2023-01-31 04:00:00]=], CloseTime = [=[2023-02-14 03:59:59]=]},
    [29] = {id = 29, TimeLimit = 0, OpenTime = [=[2023-03-09 04:00:00]=], CloseTime = [=[2024-02-14 03:59:59]=]},
    [30] = {id = 30, TimeLimit = 0, OpenTime = [=[2023-03-09 04:00:00]=], CloseTime = [=[2024-02-14 03:59:59]=]},
    [10001] = {id = 10001, TimeLimit = 0, OpenTime = [=[0]=], CloseTime = [=[0]=]},
    [10002] = {id = 10002, TimeLimit = 0, OpenTime = [=[0]=], CloseTime = [=[0]=]},
    [10003] = {id = 10003, TimeLimit = 0, OpenTime = [=[0]=], CloseTime = [=[0]=]},
    [10004] = {id = 10004, TimeLimit = 0, OpenTime = [=[0]=], CloseTime = [=[0]=]},
    [10005] = {id = 10005, TimeLimit = 0, OpenTime = [=[0]=], CloseTime = [=[0]=]},
    [10006] = {id = 10006, TimeLimit = 0, OpenTime = [=[0]=], CloseTime = [=[0]=]}
}

ccommoditclothes.AllIds = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 10001, 10002, 10003, 10004, 10005, 10006}

-- Permanent costume slots for the server-managed catalogue.
for id = 31, 511 do
    ccommoditclothes.Data[id] = {id = id, TimeLimit = 0, OpenTime = "0", CloseTime = "0"}
    table.insert(ccommoditclothes.AllIds, id)
end

return ccommoditclothes
