"""Default content for user-editable lists. Seeded once; afterwards the database is the source of truth."""

DEFAULT_VARIABLES = {
    'task_priorities': ['Urgent', 'High', 'Medium', 'Low'],
    'symbols': ["BTC", "ETH", "USDT", "BNB", "ARB", "ADA", "XRP", "DOGE", "AVAX", "SUI", "SOL", "XAU", "UNI", "INJ", "ZK", "HYPE", "BOME", "ASTER", "PENGU", "LINK", "NEAR", "AAVE", "WLD", "MON", "ZEC", "PUMPFUN", "RUNE", "AAPL", "DOT", "TTWO", "ICP", "OPENAI", "DASH", "NVDA", "RAY", "VET", "ANTHROPIC"],
    'exchanges': ["Bitunix", "Nobitex", "Apex", "Spot"],
    'fee_rates': ["0.06", "0.02", "0.1", "0.13", "0.2", "0.25", "0.05"],
    'mental_states': ["Calm", "Angry", "Happy", "Stressful", "Doubt", "Focused", "Not Focused", "Confidence", "Sleapy", "Tired", "StopLoss Pressure", "Excited", "Upset", "Bored", "Fomo", "Sad", "Sleep"],
    'strategies': ["All", "Breack Fast", "Breack true", "Touch 1", "Touch 2", "Reaction", "News Triding", "Pattern", "FOMO", "SanSiden", "Candel Setup", "Pattern", "Touch 3", "Box Breack", "Line Breack", "TCP Strategy"],
    'mistakes': ["Fake-Breakout", "Fake-Reaction", "FOMO", "Not Strategy", "Bad Signal", "Wrong click", "Feeling", "Greed", "Disponted", "Fast login", "News Trade"],
    'trackings': ["Close by Myself", "Fomo Close", "Tack profit", "Stoploss", "Stoploss on TP"],
    'timeframes': ["15M", "1H", "4H", "1D", "1W", "1M"],
    'vision': ['Bullish', 'Bearish', 'Range', 'Bad Market'],
    'confirmations': ['Candle close', 'Volume spike', 'Retest', 'Divergence', 'Higher-timeframe aligned'],
    'order_types': ['Market', 'Limit', 'Stop', 'Other'],
    'exit_types': ['TP', 'SL', 'Manual', 'Trailing', 'Partial', 'Other'],
    'event_categories': ['Personal', 'Work', 'Trade', 'Family', 'Health', 'Reminder'],
    'risks': ['0.5', '1', '2'],
}

# kind -> (english title, persian title, description key) is defined in the frontend; the backend only validates kinds.
VARIABLE_KINDS = tuple(DEFAULT_VARIABLES.keys())

DEFAULT_HABITS = [
    'خواب و استراحت کافی داشتم',
    'مهم‌ترین کار روزم را پیش بردم',
    'زمانی برای حرکت یا ورزش داشتم',
    'مطالعه یا یادگیری انجام دادم',
    'با تمرکز و بدون حواس‌پرتی کار کردم',
    'به ارتباطات و آدم‌های مهم زندگی‌ام رسیدم',
    'برای خودم زمان آزاد گذاشتم',
    'پایان روز را مرور کردم',
]

DEFAULT_GOAL_LISTS = [('اهداف هفتگی', 'Weekly goals'), ('اهداف ماهانه', 'Monthly goals'),
                      ('اهداف شش‌ماهه', '6-month goals'), ('اهداف سالانه', 'Yearly goals')]

DEFAULT_TRADE_CHECKS = [
    ('btc_state', 'BTC state', ['Uptrend', 'Range', 'Downtrend']),
    ('btc_d_state', 'BTC.D state', ['Uptrend', 'Range', 'Downtrend']),
    ('usdt_d_state', 'USDT.D state', ['Uptrend', 'Range', 'Downtrend']),
    ('htf_trend_check', 'Higher timeframe trend', ['Uptrend', 'Range', 'Downtrend']),
    ('sr_test', 'S/R test', ['1', '2', '3+']),
    ('candle_shape', 'Candle shape', ['Suitable', 'Normal', 'Bad']),
    ('btc_pair', 'BTC pair', ['Uptrend', 'Range', 'Downtrend']),
    ('rsi_breakout', 'RSI breakout', ['Yes', 'No']),
    ('sma7', 'SMA 7', ['Close', 'Far']),
    ('volume_check', 'Volume', ['Increasing', 'Range', 'Decreasing']),
    ('news', 'News', ['Yes', 'No']),
    ('sl_tp_size', 'SL / TP size', ['Big', 'Appropriate', 'Small']),
]

DEFAULT_SETTINGS = {
    'display_name': 'Bardi', 'auto_sync': '1', 'sync_interval_min': '15',
    'pnl_mode': 'auto', 'date_mode': 'auto',
}
